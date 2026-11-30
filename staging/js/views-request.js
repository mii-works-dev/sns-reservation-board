/*
 * AIへの一括依頼
 *  ・同じ担当AIへの依頼を、投稿先（アカウント）をまたいでまとめて1つの依頼文にする
 *  ・依頼する投稿先は個別に選べる
 *  ・コピー／共有しただけでは「依頼済み」にしない。「依頼済みにする」を押したときだけ変更
 *  ・みい（自分で投稿）の投稿先は、投稿文のコピーが中心
 * opt = { postId?, destIds? }  postId があればその投稿だけ、なければ予定日時が来ていない全投稿
 */
(function (App) {
  'use strict';

  const U = App.util;
  const esc = U.esc;

  App.openRequest = function (opt) {
    opt = opt || {};
    let showDone = false;
    let agentId = null;
    const picked = {}; // key → true/false
    const keyOf = (p, t) => p.id + '|' + t.destId;

    const collect = () => {
      const posts = opt.postId ? [App.store.get(opt.postId)].filter(Boolean) : App.store.all().filter((p) => !App.isPast(p.date, p.time));
      const items = [];
      posts.forEach((p) => p.targets.forEach((t) => {
        if (opt.destIds && opt.postId && !opt.destIds.includes(t.destId)) return;
        if (!showDone && !App.status(t.status).beforeRequest && !(opt.destIds && opt.destIds.includes(t.destId))) return;
        const a = App.targetAssignee(t);
        items.push({ post: p, target: t, agent: a });
      }));
      return items;
    };

    App.ui.push({
      title: opt.postId ? 'AIへ依頼（この投稿）' : 'AIへ依頼（まとめて）',
      backLabel: opt.postId ? '戻る' : 'カレンダー',
      render(body) {
        const items = collect();
        const groups = {};
        items.forEach((it) => {
          const id = it.agent ? it.agent.id : '';
          (groups[id] = groups[id] || []).push(it);
        });
        const ids = App.ASSIGNEES.map((a) => a.id).filter((id) => groups[id]).concat(groups[''] ? [''] : []);
        if (!ids.includes(agentId)) {
          const firstAi = ids.find((id) => App.isAi(App.agent(id)));
          agentId = firstAi != null ? firstAi : ids[0] != null ? ids[0] : null;
        }
        const list = groups[agentId] || [];
        const agent = App.agent(agentId);
        // 初めて表示するものの選択の初期値：指定された投稿先、または「作成済み」で投稿文があるもの
        list.forEach((it) => {
          const k = keyOf(it.post, it.target);
          if (picked[k] === undefined) {
            picked[k] = opt.destIds ? opt.destIds.includes(it.target.destId) : it.target.status === 'drafted' && !!it.target.body.trim();
          }
        });

        const tabs = ids.map((id) => {
          const a = App.agent(id);
          return '<button type="button" class="chip' + (id === agentId ? ' is-on' : '') + '" data-agent="' + esc(id) + '">' +
            esc(a ? a.name : '担当未設定') + '（' + groups[id].length + '）</button>';
        }).join('');

        let html =
          '<div class="chips">' + (tabs || '<span class="muted">依頼できる投稿先はありません</span>') + '</div>' +
          '<label class="check small"><input type="checkbox" name="showDone"' + (showDone ? ' checked' : '') + '> 依頼・予約済み／投稿済みも表示</label>';

        if (!list.length) {
          body.innerHTML = html + '<p class="empty">' + (opt.postId ? 'この投稿に依頼できる投稿先はありません' : '依頼前（未作成・作成済み）の投稿先はありません') + '</p>';
          bind(body);
          return;
        }

        if (agent && !App.isAi(agent)) {
          // 自分で投稿する担当（みい）：コピー中心
          html += '<p class="muted small">' + esc(agent.name) + 'が自分で投稿する投稿先です。投稿文をコピーして投稿してください。</p>' +
            '<ul class="req-list">' + list.map((it) =>
              '<li class="req-row">' +
                '<div class="req-main"><b>' + esc(App.targetLabel(it.target)) + '</b>　' + App.h.statusPill(it.target.status) +
                  '<div class="muted small">' + esc(U.formatDateTimeJa(it.post.date, it.post.time)) + '・' + esc(it.post.title || '（無題）') + '</div>' +
                  (it.target.body ? '' : '<div class="warn small">投稿文がまだありません</div>') + '</div>' +
                '<div class="row-actions">' +
                  '<button type="button" class="btn btn-small" data-copy-one="' + esc(keyOf(it.post, it.target)) + '">投稿文をコピー</button>' +
                  App.h.statusSelect('st', it.target.status).replace('<select', '<select data-status-one="' + esc(keyOf(it.post, it.target)) + '"') +
                '</div>' +
              '</li>').join('') + '</ul>';
          body.innerHTML = html;
          bind(body, list);
          return;
        }

        const chosen = list.filter((it) => picked[keyOf(it.post, it.target)]);
        html +=
          '<ul class="req-list">' + list.map((it) => {
            const k = keyOf(it.post, it.target);
            return '<li class="req-row">' +
              '<label class="check req-main"><input type="checkbox" data-pick="' + esc(k) + '"' + (picked[k] ? ' checked' : '') + '> ' +
                '<span><b>' + esc(App.targetLabel(it.target)) + '</b>　' + App.h.statusPill(it.target.status) +
                '<span class="muted small block">' + esc(U.formatDateTimeJa(it.post.date, it.post.time)) + '・' + esc(it.post.title || '（無題）') + '・' + it.target.body.length + '文字</span>' +
                (it.target.body.trim() ? '' : '<span class="warn small block">投稿文がまだありません</span>') +
                '</span></label>' +
            '</li>';
          }).join('') + '</ul>' +
          '<p class="small">選択中：' + chosen.length + '件</p>' +
          '<div class="dp-actions">' +
            '<button type="button" class="btn btn-primary" data-act="copy"' + (chosen.length ? '' : ' disabled') + '>依頼文をコピー</button>' +
            (U.canShare() ? '<button type="button" class="btn" data-act="share"' + (chosen.length ? '' : ' disabled') + '>共有（アプリへ）</button>' : '') +
          '</div>' +
          '<details class="help"><summary>依頼文を確認</summary><pre class="req-preview">' + esc(chosen.length ? App.text.requestText(agent || { name: '未設定' }, chosen) : '') + '</pre></details>' +
          '<div class="req-done">' +
            '<p class="small">' + esc(agent ? agent.name : '担当') + 'に渡し終えたら、下のボタンで「依頼・予約済み」にしてください（コピーしただけでは変わりません）。</p>' +
            '<button type="button" class="btn" data-act="mark"' + (chosen.length ? '' : ' disabled') + '>選んだ' + chosen.length + '件を依頼済みにする</button>' +
          '</div>';
        body.innerHTML = html;
        bind(body, list, chosen, agent);
      },
    });

    function bind(body, list, chosen, agent) {
      const byKey = {};
      (list || []).forEach((it) => { byKey[keyOf(it.post, it.target)] = it; });
      body.onchange = (e) => {
        const t = e.target;
        if (t.name === 'showDone') { showDone = t.checked; App.ui.redrawTop(); }
        else if (t.dataset.pick) { picked[t.dataset.pick] = t.checked; App.ui.redrawTop(); }
        else if (t.dataset.statusOne) {
          const it = byKey[t.dataset.statusOne];
          App.store.patchTarget(it.post.id, it.target.destId, { status: t.value });
          App.refreshMain();
          App.ui.redrawTop();
        }
      };
      body.onclick = async (e) => {
        const ag = e.target.closest('[data-agent]');
        if (ag) { agentId = ag.dataset.agent; App.ui.redrawTop(); return; }
        const one = e.target.closest('[data-copy-one]');
        if (one) {
          const it = byKey[one.dataset.copyOne];
          App.ui.toast((await U.copyText(App.text.postText(it.target))) ? '投稿文をコピーしました' : 'コピーできませんでした', 'ok');
          return;
        }
        const b = e.target.closest('[data-act]');
        if (!b || !chosen || !chosen.length) return;
        const text = App.text.requestText(agent || { name: '未設定' }, chosen);
        if (b.dataset.act === 'copy') {
          const ok = await U.copyText(text);
          App.ui.toast(ok ? (agent && agent.copiedMessage) || (agent ? agent.name : '') + 'への依頼文をコピーしました' : 'コピーできませんでした', ok ? 'ok' : 'error');
        } else if (b.dataset.act === 'share') {
          const r = await U.shareText('SNS予約投稿の依頼', text);
          if (r === 'failed') App.ui.toast('共有できませんでした。コピーを使ってください', 'error');
        } else if (b.dataset.act === 'mark') {
          if (!confirm(chosen.length + '件を「依頼・予約済み」にしますか？')) return;
          const now = new Date().toISOString();
          chosen.forEach((it) => {
            if (App.status(it.target.status).beforeRequest) App.store.patchTarget(it.post.id, it.target.destId, { status: 'requested', requestedAt: now });
          });
          App.refreshMain();
          App.ui.redrawTop();
          App.ui.toast(chosen.length + '件を依頼済みにしました', 'ok');
        }
      };
    }
  };
})(window.SNSBoard = window.SNSBoard || {});

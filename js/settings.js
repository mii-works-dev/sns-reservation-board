/*
 * 設定画面（SNSごとの既定の担当）
 * SNS と担当者の一覧は config.js の SNS_LIST / ASSIGNEES から作るので、
 * どちらを追加しても自動で選択肢に出ます。
 */
(function (App) {
  'use strict';

  var U = App.util;
  var dialog, form, onSaved;

  function render() {
    var wrap = document.getElementById('st-default-ai');
    wrap.innerHTML = App.SNS_LIST.map(function (s) {
      var current = App.settings.getDefaultAiId(s.id);
      var options = '<option value="">未設定</option>' + App.ASSIGNEES.map(function (a) {
        return '<option value="' + U.esc(a.id) + '"' + (a.id === current ? ' selected' : '') + '>' +
          U.esc(a.name) + (App.isAi(a) ? '' : '（本人）') + '</option>';
      }).join('');
      return (
        '<label class="st-row">' +
        '<span class="st-sns">' + U.esc(s.name) + '</span>' +
        '<select name="ai-' + U.esc(s.id) + '">' + options + '</select>' +
        '</label>'
      );
    }).join('');
  }

  App.settingsView = {
    init: function (opts) {
      onSaved = opts.onSaved;
      dialog = document.getElementById('settings-dialog');
      form = document.getElementById('settings-form');
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var map = {};
        App.SNS_LIST.forEach(function (s) {
          map[s.id] = form.elements['ai-' + s.id].value;
        });
        var ok = App.settings.setDefaultAiBySns(map);
        dialog.close();
        onSaved(ok);
      });
      form.querySelector('[data-action="cancel"]').addEventListener('click', function () {
        dialog.close();
      });
    },
    open: function () {
      render();
      dialog.showModal();
    },
  };
})(window.SNSBoard = window.SNSBoard || {});

/**
 * Zotpress editor button injector.
 * Appends a Cite button to the HugeRTE post editor toolbar by directly
 * manipulating the .tox-toolbar-overlord DOM, which is the only reliable
 * approach since postEditorConfigOverride is not implemented in this Publii version.
 */
(function() {
  if (window.__zotpressInjected) return;
  window.__zotpressInjected = true;

  var panel = null;
  var currentEditor = null;
  var PICKER_URL = '';

  try {
    var store = document.querySelector('#app').__vue__.$store;
    var siteDir = store.state.currentSite.siteDir;
    if (siteDir) PICKER_URL = 'file://' + siteDir + '/input/media/plugins/zotpress-publii/editor-picker.html';
  } catch(e) {
    console.warn('[zotpress] Could not get siteDir:', e.message);
    return;
  }

  // ── Floating panel ──
  function createPanel() {
    if (panel) return;
    panel = document.createElement('div');
    panel.id = 'zotpress-editor-panel';
    panel.style.cssText = 'position:fixed;top:60px;right:20px;width:380px;height:530px;background:#fff;border:1px solid #d0d3d8;border-radius:8px;box-shadow:0 8px 32px rgba(0,0,0,.2);z-index:2147483647;display:none;flex-direction:column;overflow:hidden;resize:both;min-width:280px;min-height:300px';

    var header = document.createElement('div');
    header.style.cssText = 'background:#f5f6f8;border-bottom:1px solid #d0d3d8;padding:7px 10px;display:flex;align-items:center;gap:8px;cursor:move;user-select:none;flex-shrink:0';
    header.innerHTML = '<span style="font-size:12px;font-weight:600;flex:1;color:#1a1d23">Zotpress Picker</span><button id="zp-close" style="border:none;background:none;cursor:pointer;font-size:16px;line-height:1;color:#666;padding:0 4px">&#x2715;</button>';
    panel.appendChild(header);

    var iframe = document.createElement('iframe');
    iframe.src = PICKER_URL;
    iframe.style.cssText = 'flex:1;border:none;width:100%;min-height:0';
    panel.appendChild(iframe);
    document.body.appendChild(panel);

    document.getElementById('zp-close').addEventListener('click', function() { panel.style.display = 'none'; });

    window.addEventListener('message', function(e) {
      if (e.data && e.data.type === 'zotpress-insert' && currentEditor) {
        currentEditor.insertContent(e.data.shortcode);
        panel.style.display = 'none';
      }
    });

    // Draggable
    var ox, oy, mx, my;
    header.addEventListener('mousedown', function(e) {
      if (e.target.id === 'zp-close') return;
      e.preventDefault();
      ox = panel.offsetLeft; oy = panel.offsetTop; mx = e.clientX; my = e.clientY;
      function move(ev) {
        panel.style.right = 'auto';
        panel.style.left = (ox + ev.clientX - mx) + 'px';
        panel.style.top  = (oy + ev.clientY - my) + 'px';
      }
      function up() { document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', up); }
      document.addEventListener('mousemove', move);
      document.addEventListener('mouseup', up);
    });
  }

  function togglePanel(editor) {
    currentEditor = editor;
    if (!panel) createPanel();
    panel.style.display = (panel.style.display === 'none' || !panel.style.display) ? 'flex' : 'none';
  }

  // ── Add button to the HugeRTE toolbar DOM ──
  function addToolbarButton(editor) {
    var container = editor.getContainer();
    if (!container) return;

    // Don't add twice
    if (container.querySelector('#zotpress-toolbar-btn')) return;

    // Find the overlord — the wrapper for all toolbar rows
    var overlord = container.querySelector('.tox-toolbar-overlord');
    if (!overlord) {
      console.warn('[zotpress] .tox-toolbar-overlord not found');
      return;
    }

    // Build a new toolbar row in the exact same structure HugeRTE uses:
    // .tox-toolbar > [role=toolbar].tox-toolbar__group > button.tox-tbtn
    var toolbarRow = document.createElement('div');
    toolbarRow.className = 'tox-toolbar';

    var group = document.createElement('div');
    group.setAttribute('role', 'toolbar');
    group.setAttribute('title', '');
    group.className = 'tox-toolbar__group';

    var btn = document.createElement('button');
    btn.id = 'zotpress-toolbar-btn';
    btn.type = 'button';
    btn.className = 'tox-tbtn';
    btn.setAttribute('aria-label', 'Zotpress');
    btn.setAttribute('data-mce-name', 'zotpress');
    btn.setAttribute('title', 'Insert Zotero citation');
    btn.setAttribute('tabindex', '-1');
    btn.setAttribute('aria-disabled', 'false');
    btn.setAttribute('aria-pressed', 'false');
    btn.style.cssText = 'width:auto;padding:0 8px;gap:4px;';
    btn.innerHTML = '<svg class="tox-icon tox-tbtn__icon-wrap" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg><span class="tox-tbtn__select-label" style="margin-left:4px">Cite</span>';

    btn.addEventListener('click', function(e) {
      e.preventDefault();
      e.stopPropagation();
      togglePanel(editor);
    });
    btn.addEventListener('mouseover', function() { btn.classList.add('tox-tbtn--hover'); });
    btn.addEventListener('mouseout',  function() { btn.classList.remove('tox-tbtn--hover'); });

    group.appendChild(btn);
    toolbarRow.appendChild(group);
    overlord.appendChild(toolbarRow);

    console.log('[zotpress] Cite button added to toolbar');
  }

  // ── Hook into HugeRTE ──
  function tryAddButton(editor, delay) {
    setTimeout(function() {
      if (!editor.getContainer || !editor.getContainer()) return;
      addToolbarButton(editor);
    }, delay || 300);
  }

  function hookHugerte() {
    var hr = window.hugerte || window.tinymce;
    if (!hr) { setTimeout(hookHugerte, 300); return; }

    // Future editors (Vue router navigates to post editor after settings close)
    hr.on('AddEditor', function(e) {
      console.log('[zotpress] AddEditor:', e.editor.id);
      e.editor.on('PostRender', function() { tryAddButton(e.editor, 200); });
      e.editor.on('init', function() { tryAddButton(e.editor, 400); });
    });

    // Already-active editor
    if (hr.activeEditor) {
      console.log('[zotpress] activeEditor:', hr.activeEditor.id);
      tryAddButton(hr.activeEditor, 300);
    }

    // MutationObserver: catches editor re-init on route change
    var debounce;
    var observer = new MutationObserver(function() {
      clearTimeout(debounce);
      debounce = setTimeout(function() {
        var hr2 = window.hugerte || window.tinymce;
        if (!hr2 || !hr2.activeEditor) return;
        var container = hr2.activeEditor.getContainer();
        if (container && !container.querySelector('#zotpress-toolbar-btn')) {
          addToolbarButton(hr2.activeEditor);
        }
      }, 400);
    });
    observer.observe(document.body, { childList: true, subtree: false });
  }

  hookHugerte();
})();

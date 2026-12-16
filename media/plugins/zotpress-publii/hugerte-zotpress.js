/**
 * Zotpress HugeRTE/TinyMCE plugin
 * Adds a toolbar button that opens the Zotpress Library Picker panel.
 * Compatible with HugeRTE (Publii ≥ 0.48) and TinyMCE 6.x.
 */
(function() {
'use strict';

// Support both HugeRTE (window.hugerte) and TinyMCE (window.tinymce)
var editorNS = window.hugerte || window.tinymce;
if (!editorNS) return;

editorNS.PluginManager.add('zotpress', function(editor) {

  var panel = null;
  var iframe = null;
  var PICKER_URL = '';

  // Derive the picker URL from the Publii store
  try {
    var store = window.parent.document.querySelector('#app').__vue__.$store;
    var siteDir = store.state.currentSite.siteDir;
    PICKER_URL = 'file://' + siteDir + '/input/media/plugins/zotpress-publii/editor-picker.html';
  } catch(e) {
    console.warn('[zotpress] Could not get siteDir:', e.message);
  }

  // ── Create floating panel ──
  function createPanel() {
    panel = document.createElement('div');
    panel.id = 'zotpress-panel';
    panel.style.cssText = [
      'position:fixed', 'top:60px', 'right:20px',
      'width:380px', 'height:520px',
      'background:#fff', 'border:1px solid #d0d3d8',
      'border-radius:8px', 'box-shadow:0 8px 32px rgba(0,0,0,.18)',
      'z-index:999999', 'display:none', 'flex-direction:column',
      'overflow:hidden', 'resize:both'
    ].join(';');

    // Header bar with drag + close
    var header = document.createElement('div');
    header.style.cssText = 'background:#f5f6f8;border-bottom:1px solid #d0d3d8;padding:7px 10px;display:flex;align-items:center;gap:8px;cursor:move;user-select:none;flex-shrink:0';
    header.innerHTML = '<span style="font-size:12px;font-weight:600;flex:1;color:#1a1d23">Zotpress Picker</span>' +
      '<button id="zotpress-close" style="border:none;background:none;cursor:pointer;font-size:16px;line-height:1;color:#666;padding:0 2px">✕</button>';
    panel.appendChild(header);

    // Iframe
    iframe = document.createElement('iframe');
    iframe.src = PICKER_URL;
    iframe.style.cssText = 'flex:1;border:none;width:100%;min-height:0';
    iframe.setAttribute('frameborder', '0');
    panel.appendChild(iframe);

    document.body.appendChild(panel);

    // Close button
    document.getElementById('zotpress-close').addEventListener('click', hidePanel);

    // Listen for shortcode insertion from iframe
    window.addEventListener('message', function(e) {
      if (e.data && e.data.type === 'zotpress-insert') {
        editor.insertContent(e.data.shortcode);
        hidePanel();
      }
    });

    // Draggable
    makeDraggable(panel, header);
  }

  function showPanel() {
    if (!panel) createPanel();
    panel.style.display = 'flex';
  }

  function hidePanel() {
    if (panel) panel.style.display = 'none';
  }

  function makeDraggable(el, handle) {
    var ox = 0, oy = 0, mx = 0, my = 0;
    handle.addEventListener('mousedown', function(e) {
      e.preventDefault();
      ox = el.offsetLeft; oy = el.offsetTop;
      mx = e.clientX; my = e.clientY;
      document.addEventListener('mousemove', onMove);
      document.addEventListener('mouseup', onUp);
    });
    function onMove(e) {
      var dx = e.clientX - mx, dy = e.clientY - my;
      el.style.left = (ox + dx) + 'px';
      el.style.top  = (oy + dy) + 'px';
      el.style.right = 'auto';
    }
    function onUp() {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
    }
  }

  // ── Register toolbar button ──
  editor.ui.registry.addButton('zotpress', {
    text: 'Zotpress',
    tooltip: 'Insert Zotero citation',
    onAction: function() {
      if (panel && panel.style.display !== 'none') hidePanel();
      else showPanel();
    }
  });

  // ── Register menu item (for menu bar) ──
  editor.ui.registry.addMenuItem('zotpress', {
    text: 'Zotpress citation…',
    onAction: showPanel
  });

  return {
    getMetadata: function() {
      return { name: 'Zotpress', url: 'https://getpublii.com' };
    }
  };
});

})();

/* Freddy Fazbear's Pizza: мінімальний рантайм шаблонів (без залежностей).
   Підтримує {{змінні}}, <sc-for>, <sc-if>, <dc-import> та обробники подій. */
(function (global) {
  'use strict';

  var registry = {};
  var parseCache = {};
  var HOLE = /\{\{\s*([^{}]+?)\s*\}\}/g;
  var WHOLE = /^\s*\{\{\s*([^{}]+?)\s*\}\}\s*$/;
  var XHTML = 'http://www.w3.org/1999/xhtml';

  function Logic(props) {
    this.props = props || {};
    this.state = {};
    this._app = null;
  }
  Logic.prototype.setState = function (patch) {
    var next = typeof patch === 'function' ? patch(this.state) : patch;
    this.state = Object.assign({}, this.state, next);
    if (this._app) this._app.render();
  };
  Logic.prototype.forceUpdate = function () {
    if (this._app) this._app.render();
  };
  Logic.prototype.renderVals = function () {
    return {};
  };

  function parse(str) {
    if (!parseCache[str]) {
      var t = document.createElement('template');
      t.innerHTML = str;
      parseCache[str] = t.content;
    }
    return parseCache[str];
  }

  function lookup(path, scope) {
    if (path === 'true') return true;
    if (path === 'false') return false;
    if (path === 'null') return null;
    if (/^-?\d+(\.\d+)?$/.test(path)) return Number(path);
    var parts = path.split('.');
    var first = parts[0];
    var cur;
    var found = false;
    for (var s = scope; s; s = s.parent) {
      if (s.vals && Object.prototype.hasOwnProperty.call(s.vals, first)) {
        cur = s.vals[first];
        found = true;
        break;
      }
    }
    if (!found) return undefined;
    for (var i = 1; i < parts.length; i++) {
      if (cur == null) return undefined;
      cur = cur[parts[i]];
    }
    return cur;
  }

  function interpolate(str, scope) {
    return str.replace(HOLE, function (_, p) {
      var v = lookup(p, scope);
      return v == null ? '' : String(v);
    });
  }

  function holeValue(str, scope) {
    var m = WHOLE.exec(str);
    if (m) return lookup(m[1], scope);
    return interpolate(str, scope);
  }

  function camel(name) {
    return name.replace(/-([a-z])/g, function (_, c) { return c.toUpperCase(); });
  }

  function createEl(node) {
    var ns = node.namespaceURI;
    if (ns && ns !== XHTML) return document.createElementNS(ns, node.localName);
    return document.createElement(node.localName);
  }

  function renderNodes(list, scope, parent) {
    for (var i = 0; i < list.length; i++) {
      var node = list[i];
      if (node.nodeType === 3) {
        parent.appendChild(document.createTextNode(interpolate(node.nodeValue, scope)));
        continue;
      }
      if (node.nodeType !== 1) continue;
      var tag = node.localName;

      if (tag === 'sc-for') {
        var items = holeValue(node.getAttribute('list') || '', scope) || [];
        var as = node.getAttribute('as') || 'item';
        for (var k = 0; k < items.length; k++) {
          var vals = { $index: k };
          vals[as] = items[k];
          renderNodes(node.childNodes, { vals: vals, parent: scope }, parent);
        }
        continue;
      }

      if (tag === 'sc-if') {
        if (holeValue(node.getAttribute('value') || '', scope)) {
          renderNodes(node.childNodes, scope, parent);
        }
        continue;
      }

      if (tag === 'dc-import') {
        var def = registry[node.getAttribute('name')];
        if (!def) continue;
        var props = {};
        for (var a = 0; a < node.attributes.length; a++) {
          var at = node.attributes[a];
          if (at.name === 'name' || at.name.indexOf('hint-') === 0) continue;
          props[camel(at.name)] = holeValue(at.value, scope);
        }
        var inst = new def.Component(props);
        var childVals = inst.renderVals() || {};
        renderNodes(def.tpl.childNodes, { vals: childVals, parent: null }, parent);
        continue;
      }

      var el = createEl(node);
      for (var j = 0; j < node.attributes.length; j++) {
        var attr = node.attributes[j];
        var name = attr.name;
        var value = attr.value;
        var whole = WHOLE.test(value);
        if (/^on[a-z]+$/.test(name) && whole) {
          var fn = holeValue(value, scope);
          if (typeof fn === 'function') {
            var evType = name.slice(2);
            if (evType === 'change') evType = 'input';
            el.addEventListener(evType, fn);
          }
          continue;
        }
        if (whole) {
          var v = holeValue(value, scope);
          if (v == null) continue;
          el.setAttribute(name, String(v));
        } else {
          el.setAttribute(name, interpolate(value, scope));
        }
      }
      renderNodes(node.childNodes, scope, el);
      parent.appendChild(el);
    }
  }

  function domPath(root, el) {
    var path = [];
    while (el && el !== root) {
      var p = el.parentNode;
      if (!p) return null;
      path.unshift(Array.prototype.indexOf.call(p.childNodes, el));
      el = p;
    }
    return el === root ? path : null;
  }

  function byPath(root, path) {
    var el = root;
    for (var i = 0; i < path.length; i++) {
      if (!el || !el.childNodes[path[i]]) return null;
      el = el.childNodes[path[i]];
    }
    return el;
  }

  global.DC = {
    Logic: Logic,
    define: function (name, tplStr, factory) {
      registry[name] = { tpl: parse(tplStr), Component: factory(Logic) };
    },
    mount: function (container, tplStr, factory) {
      var Component = factory(Logic);
      var inst = new Component({});
      var tpl = parse(tplStr);
      var first = true;
      var app = {
        render: function () {
          var scope = { vals: inst.renderVals() || {}, parent: null };
          var saved = {};
          var path = null;
          var sx = window.scrollX;
          var sy = window.scrollY;
          if (!first) {
            container.querySelectorAll('input[id],textarea[id],select[id]').forEach(function (e) { saved[e.id] = e.value; });
            var act = document.activeElement;
            if (act && act !== document.body && container.contains(act)) path = domPath(container, act);
          }
          var frag = document.createDocumentFragment();
          renderNodes(tpl.childNodes, scope, frag);
          container.replaceChildren(frag);
          if (!first) {
            Object.keys(saved).forEach(function (id) {
              var e = document.getElementById(id);
              if (e && e.value !== saved[id]) e.value = saved[id];
            });
            window.scrollTo(sx, sy);
            if (path) {
              var target = byPath(container, path);
              if (target && target.focus) target.focus({ preventScroll: true });
            }
          }
          first = false;
        }
      };
      inst._app = app;
      app.render();
    }
  };
})(window);

DC.define("Header", "<header style=\"background: #121216; border-bottom: 2px solid #C88A36; font-family: 'Montserrat', sans-serif; color: #F5F5F7\">\n<div style=\"max-width: 1280px; margin: 0 auto; padding: 16px 40px; box-sizing: border-box; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px 32px\">\n<a href=\"index.html\" style=\"font-family: 'VT323', monospace; font-size: 34px; line-height: 1; color: #C88A36; letter-spacing: 1px\">Freddy Fazbear's Pizza<\/a>\n<button type=\"button\" id=\"menuToggle\" class=\"menu-toggle\" aria-expanded=\"false\" aria-controls=\"mainNav\" aria-label=\"Відкрити меню\">☰ Меню<\/button>\n<nav id=\"mainNav\" class=\"site-nav\" aria-label=\"Головна навігація\" style=\"display: flex; flex-wrap: wrap; gap: 4px 24px; font-size: 15px; font-weight: 600\">\n<sc-for list=\"{{links}}\" as=\"l\" hint-placeholder-count=\"6\">\n<a href=\"{{l.href}}\" style=\"display: block; padding: 12px 0 9px; color: {{l.color}}; border-bottom: 3px solid {{l.line}}\">{{l.label}}<\/a>\n<\/sc-for>\n<\/nav>\n<div style=\"display: flex; flex-wrap: wrap; align-items: center; gap: 8px 20px\">\n<a href=\"Account.html\" style=\"display: block; padding: 12px 0; font-size: 15px; font-weight: 600\">Кабінет<\/a>\n<a href=\"tel:+380440000000\" style=\"display: block; padding: 12px 0; font-size: 16px; font-weight: 700\">+380 44 000 00 00<\/a>\n<a href=\"Menu.html\" style=\"display: flex; align-items: center; justify-content: center; min-height: 48px; padding: 0 24px; box-sizing: border-box; background: #E63946; color: #121216; font-weight: 700; font-size: 19px; border-radius: 4px\">Кошик (0)<\/a>\n<\/div>\n<\/div>\n<\/header>", function (DCLogic) {
class Component extends DCLogic {
renderVals() {
const cur = this.props.current ?? '';
const defs = [
{ key: 'menu', href: 'Menu.html', label: 'Меню' },
{ key: 'actions', href: 'Actions.html', label: 'Акції' },
{ key: 'news', href: 'News.html', label: 'Новини' },
{ key: 'about', href: 'About.html', label: 'Про піцерію' },
{ key: 'delivery', href: 'Delivery.html', label: 'Доставка та оплата' },
{ key: 'reviews', href: 'Reviews.html', label: 'Відгуки' },
{ key: 'contacts', href: 'Contacts.html', label: 'Контакти' }
];
return {
links: defs.map((d) => ({
href: d.href,
label: d.label,
color: d.key === cur ? '#C88A36' : '#F5F5F7',
line: d.key === cur ? '#C88A36' : 'transparent'
}))
};
}
}
return Component;
});
DC.define("Footer", "<footer style=\"background: #121216; border-top: 2px solid #3a3a46; font-family: 'Montserrat', sans-serif; color: #F5F5F7\">\n<div style=\"max-width: 1280px; margin: 0 auto; padding: 56px 40px 40px; box-sizing: border-box; display: grid; grid-template-columns: repeat(auto-fit, minmax(min(220px, 100%), 1fr)); gap: 40px\">\n<div style=\"display: flex; flex-direction: column; gap: 12px\">\n<span style=\"font-family: 'VT323', monospace; font-size: 32px; line-height: 1; color: #C88A36\">Freddy Fazbear's Pizza<\/span>\n<p style=\"margin: 0; font-size: 15px; line-height: 1.6; color: #A8A8B3\">Ретро-піцерія 1993 року та сервіс доставки піци.<\/p>\n<\/div>\n<div style=\"display: flex; flex-direction: column\">\n<h3 style=\"margin: 0 0 8px; font-family: 'Oswald', sans-serif; font-weight: 500; font-size: 20px; color: #F5F5F7\">Сторінки<\/h3>\n<a href=\"Menu.html\" style=\"padding: 10px 0; font-size: 15px; color: #A8A8B3\">Меню<\/a>\n<a href=\"Actions.html\" style=\"padding: 10px 0; font-size: 15px; color: #A8A8B3\">Акції<\/a>\n<a href=\"News.html\" style=\"padding: 10px 0; font-size: 15px; color: #A8A8B3\">Новини<\/a>\n<a href=\"About.html\" style=\"padding: 10px 0; font-size: 15px; color: #A8A8B3\">Про піцерію<\/a>\n<a href=\"Reviews.html\" style=\"padding: 10px 0; font-size: 15px; color: #A8A8B3\">Відгуки<\/a>\n<\/div>\n<div style=\"display: flex; flex-direction: column\">\n<h3 style=\"margin: 0 0 8px; font-family: 'Oswald', sans-serif; font-weight: 500; font-size: 20px; color: #F5F5F7\">Сервіс<\/h3>\n<a href=\"Delivery.html\" style=\"padding: 10px 0; font-size: 15px; color: #A8A8B3\">Доставка та оплата<\/a>\n<a href=\"Tracking.html\" style=\"padding: 10px 0; font-size: 15px; color: #A8A8B3\">Відстежити замовлення<\/a>\n<a href=\"Booking.html\" style=\"padding: 10px 0; font-size: 15px; color: #A8A8B3\">Бронювання столика<\/a>\n<a href=\"Parties.html\" style=\"padding: 10px 0; font-size: 15px; color: #A8A8B3\">Дитячі свята<\/a>\n<a href=\"Account.html\" style=\"padding: 10px 0; font-size: 15px; color: #A8A8B3\">Особистий кабінет<\/a>\n<\/div>\n<div style=\"display: flex; flex-direction: column\">\n<h3 style=\"margin: 0 0 8px; font-family: 'Oswald', sans-serif; font-weight: 500; font-size: 20px; color: #F5F5F7\">Контакти<\/h3>\n<p style=\"margin: 0; padding: 6px 0; font-size: 15px; line-height: 1.5; color: #A8A8B3\">вул. Піцерійна, 1, [ВАШЕ МІСТО]<\/p>\n<p style=\"margin: 0; padding: 6px 0; font-size: 15px; line-height: 1.5; color: #A8A8B3\">Щодня 10:00–06:00<\/p>\n<a href=\"tel:+380440000000\" style=\"padding: 10px 0; font-size: 15px; color: #A8A8B3\">+380 44 000 00 00<\/a>\n<a href=\"Contacts.html\" style=\"padding: 10px 0; font-size: 15px; color: #C88A36; font-weight: 600\">Усі контакти<\/a>\n<\/div>\n<\/div>\n<p style=\"max-width: 1280px; margin: 0 auto; padding: 0 40px 24px; box-sizing: border-box; font-size: 13px; line-height: 1.6; color: #A8A8B3\">© 1993 Freddy Fazbear's Pizza. Не залишайте двері відчиненими. Адміністрація не відповідає за те, що ви бачили на сцені після 00:00.<\/p>\n<div aria-hidden=\"true\" style=\"height: 40px; background: repeating-conic-gradient(#2a2a33 0 25%, #121216 0 50%) 0 0 / 40px 40px\"><\/div>\n<\/footer>", function (DCLogic) {
class Component extends DCLogic {
renderVals() {
return {};
}
}
return Component;
});
DC.define("PageHead", "<section style=\"position: relative; overflow: hidden; background: #16161c; border-bottom: 4px solid #C88A36; font-family: 'Montserrat', sans-serif; color: #F5F5F7\">\n<div aria-hidden=\"true\" style=\"position: absolute; inset: 0; pointer-events: none; opacity: 0.12; background: repeating-linear-gradient(180deg, #000000 0 2px, transparent 2px 4px)\"><\/div>\n<div aria-hidden=\"true\" style=\"position: absolute; left: 0; right: 0; bottom: 0; height: 24px; background: repeating-conic-gradient(#2a2a33 0 25%, #121216 0 50%) 0 0 / 48px 48px\"><\/div>\n<div style=\"position: relative; max-width: 1280px; margin: 0 auto; padding: 64px 40px 88px; box-sizing: border-box; display: flex; flex-direction: column; align-items: flex-start; gap: 16px\">\n<span style=\"font-family: 'VT323', monospace; font-size: 24px; line-height: 1; letter-spacing: 2px; background: #7B2CBF; color: #F5F5F7; padding: 8px 14px; border-radius: 2px\">{{kicker}}<\/span>\n<h1 style=\"margin: 0; font-family: 'Oswald', sans-serif; font-weight: 700; font-size: 56px; line-height: 1.15; color: #C88A36; max-width: 860px\">{{heading}}<\/h1>\n<p style=\"margin: 0; font-size: 19px; line-height: 1.6; color: #F5F5F7; max-width: 720px\">{{intro}}<\/p>\n<\/div>\n<\/section>", function (DCLogic) {
class Component extends DCLogic {
renderVals() {
return {
kicker: this.props.kicker ?? '',
heading: this.props.heading ?? '',
intro: this.props.intro ?? ''
};
}
}
return Component;
});

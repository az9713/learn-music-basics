export function el(tag, props = {}, kids = []) {
  const node = document.createElement(tag);
  Object.entries(props).forEach(([key, value]) => {
    if (value == null || value === false) return;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key === 'dataset') {
      Object.entries(value).forEach(([name, item]) => {
        if (item != null) node.dataset[name] = String(item);
      });
    } else if (key === 'on') {
      Object.entries(value).forEach(([event, fn]) => node.addEventListener(event, fn));
    } else node.setAttribute(key, value === true ? '' : String(value));
  });
  append(node, kids);
  return node;
}

function append(node, kid) {
  if (kid == null || kid === false) return;
  if (Array.isArray(kid)) {
    kid.forEach((item) => append(node, item));
    return;
  }
  if (kid instanceof Node) node.append(kid);
  else node.append(document.createTextNode(String(kid)));
}

export function rich(parts) {
  const frag = document.createDocumentFragment();
  const list = Array.isArray(parts) ? parts : [parts];
  list.forEach((part) => {
    if (part == null) return;
    if (typeof part === 'string' || typeof part === 'number') {
      frag.append(document.createTextNode(String(part)));
      return;
    }
    if (part.dfn) {
      const dfn = document.createElement('dfn');
      dfn.textContent = part.dfn;
      frag.append(dfn);
    }
  });
  return frag;
}

export function p(parts, className) {
  const node = el('p', className ? { class: className } : {});
  node.append(rich(parts));
  return node;
}

export function clear(node) {
  node.replaceChildren();
}

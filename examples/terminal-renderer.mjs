/**
 * A small non-DOM SurfaceRenderer for terminal-based agent hosts.
 * Layout is linearized and unsupported extension/sandbox nodes use their fallback.
 */
export class TerminalRenderer {
  lines = [];
  controls = [];

  render(view) {
    const lines = [];
    const controls = [];
    const inline = (node) => {
      if (node.kind === "text") return node.text;
      if (node.kind !== "element") return "";
      return node.children.map(inline).join("");
    };
    const registerLink = (node) => {
      const label = inline(node).trim();
      if (node.events?.click) {
        controls.push({ type: "click", handler: node.events.click });
        lines.push(`[${controls.length}] ${label}`);
      } else if (node.attrs?.href) {
        lines.push(`${label} (${node.attrs.href})`);
      }
    };
    const visitInlineLinks = (node) => {
      if (node.kind !== "element") return;
      if (node.tag.toLowerCase() === "a") registerLink(node);
      else node.children.forEach(visitInlineLinks);
    };
    const visit = (node) => {
      if (node.kind === "text") {
        if (node.text.trim()) lines.push(node.text.trim());
        return;
      }
      if (node.kind === "extension" || node.kind === "sandbox") {
        node.fallback.forEach(visit);
        return;
      }
      const tag = node.tag.toLowerCase();
      if (tag === "a") {
        registerLink(node);
        return;
      }
      if (tag === "button") {
        const label = inline(node).trim();
        if (node.attrs?.disabled || !node.events?.click) {
          lines.push(`${label} (disabled)`);
        } else {
          controls.push({ type: "click", handler: node.events.click });
          lines.push(`[${controls.length}] ${label}`);
        }
        return;
      }
      if (tag === "input" || tag === "select") {
        const type = tag === "select" ? "change" : "input";
        const handler = node.events?.[type];
        const value = String(node.props?.value ?? "");
        if (handler) {
          controls.push({ type, handler });
          lines.push(`[${controls.length}] ${tag}: ${value}`);
        } else {
          lines.push(`${tag}: ${value}`);
        }
        return;
      }
      if (tag === "img") {
        if (node.attrs?.alt) lines.push(String(node.attrs.alt));
        return;
      }
      if (
        ["p", "button", "label", "output", "figcaption", "th", "td", "li", "pre"].includes(tag) ||
        /^h[1-6]$/.test(tag)
      ) {
        const label = inline(node).trim();
        if (label) lines.push(tag === "li" ? `• ${label}` : label);
        node.children.forEach(visitInlineLinks);
        return;
      }
      node.children.forEach(visit);
    };
    view.children.forEach(visit);
    this.lines = lines;
    this.controls = controls;
  }

  /** Invoke the current control by its displayed one-based number. */
  activate(number, value) {
    const control = this.controls[number - 1];
    if (!control || (control.type !== "click" && typeof value !== "string")) return false;
    control.handler({ type: control.type, value, preventDefault() {} });
    return true;
  }

  destroy() {
    this.lines = [];
    this.controls = [];
  }
}

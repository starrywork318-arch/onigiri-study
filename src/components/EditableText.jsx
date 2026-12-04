import { useEffect, useRef, useState } from "react";
import { useTextOverride } from "@/lib/TextOverrideContext";

// Reusable inline text-editing component. Wrap any static UI text with it:
//   <h1><EditableText id="today.title">Today's study block</EditableText></h1>
// In Edit Mode the text becomes click-to-edit (contentEditable on the same
// element, so original font/size/position are preserved). Enter or blur
// saves; Escape cancels. Saved wording persists via TextOverrideContext.
// When Edit Mode is OFF, renders plain text with no handlers, so buttons,
// links and other interactive parents keep working normally.
export default function EditableText({ id, as: Tag = "span", className = "", children, title }) {
  const { editMode, overrides, save } = useTextOverride();
  const defaultText = String(children ?? "");
  const text = overrides[id] ?? defaultText;
  const ref = useRef(null);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (editing && ref.current) {
      const el = ref.current;
      el.setAttribute("contenteditable", "true");
      el.focus();
      const range = document.createRange();
      range.selectNodeContents(el);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    }
    return () => {
      if (ref.current) ref.current.removeAttribute("contenteditable");
    };
  }, [editing]);

  if (!editMode) {
    return (
      <Tag className={className} title={title}>
        {text}
      </Tag>
    );
  }

  const startEdit = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!editing) setEditing(true);
  };

  const commit = () => {
    if (!ref.current) return;
    const val = ref.current.innerText.replace(/\u00a0/g, " ").trim();
    setEditing(false);
    if (ref.current) ref.current.removeAttribute("contenteditable");
    if (val && val !== defaultText) save(id, val);
  };

  const cancel = () => {
    setEditing(false);
    if (ref.current) {
      ref.current.removeAttribute("contenteditable");
      ref.current.innerText = text;
    }
  };

  const onKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      e.stopPropagation();
      commit();
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      cancel();
    }
  };

  return (
    <Tag
      ref={ref}
      className={`${className} ep-editable${editing ? " ep-editing" : ""}`}
      title={title}
      onClick={startEdit}
      onBlur={commit}
      onKeyDown={onKeyDown}
      suppressContentEditableWarning
      spellCheck={false}
    >
      {text}
    </Tag>
  );
}
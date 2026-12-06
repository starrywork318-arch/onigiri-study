import { useEffect, useRef, useState } from "react";
import { useTextOverride } from "@/lib/TextOverrideContext";

export default function InlineTopicTitle({ title, onSave, as: Tag = "span", className = "" }) {
  const { editMode } = useTextOverride();
  const ref = useRef(null);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!editing || !ref.current) return;
    ref.current.focus();
    const range = document.createRange();
    range.selectNodeContents(ref.current);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  }, [editing]);

  const startEditing = (event) => {
    if (!editMode) return;
    event.preventDefault();
    event.stopPropagation();
    setEditing(true);
  };

  const commit = () => {
    if (!editing || !ref.current) return;
    const value = ref.current.innerText.replace(/\u00a0/g, " ").trim().slice(0, 180);
    setEditing(false);
    if (value && value !== title) onSave?.(value);
    else ref.current.innerText = title;
  };

  const cancel = (event) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    if (ref.current) ref.current.innerText = title;
    setEditing(false);
  };

  return (
    <Tag
      ref={ref}
      className={`${className}${editMode ? " ep-editable" : ""}${editing ? " ep-editing" : ""}`}
      contentEditable={editing}
      suppressContentEditableWarning
      spellCheck={false}
      onClick={startEditing}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === "Enter" && !event.shiftKey) {
          event.preventDefault();
          event.stopPropagation();
          ref.current?.blur();
        } else {
          cancel(event);
        }
      }}
      title={editMode ? "Click to edit this topic title" : undefined}
    >
      {title}
    </Tag>
  );
}

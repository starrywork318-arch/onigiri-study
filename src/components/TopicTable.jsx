import { useState } from "react";
import { DragDropContext, Droppable, Draggable } from "@hello-pangea/dnd";
import { GripVertical } from "lucide-react";
import TopicRow from "@/components/TopicRow";
import HeadingRow from "@/components/HeadingRow";
import { formatDayLabel } from "@/lib/scheduler";

export default function TopicTable({
  topics = [],
  schedule = [],
  onChange,
  onRenameTopic,
  onDeleteTopic,
  onDeleteHeading,
  onMergeHeading,
  onMoveTopic,
}) {
  const [expanded, setExpanded] = useState({});

  const headings = topics.filter((t) => t.is_heading);
  const leaves = topics.filter((t) => !t.is_heading);
  const byParent = {};
  leaves.forEach((topic) => {
    const key = topic.parent_id || "__orphan";
    (byParent[key] ||= []).push(topic);
  });

  const maxFrequency = leaves.reduce((max, topic) => Math.max(max, Number(topic.frequency) || 0), 1);

  const nextReview = (topicId) => {
    const day = schedule.find((entry) =>
      [...entry.must, ...entry.optional].some((item) => item.topic?.id === topicId)
    );
    return day ? formatDayLabel(day.date) : "—";
  };

  if (topics.length === 0) {
    return (
      <p className="rounded-[22px] border border-[#E2D8C7] bg-[#FFFDF9] px-5 py-8 text-center text-[12.5px] text-[#8A867C]">
        No topics yet. Upload your notes or a past paper above.
      </p>
    );
  }

  const orphans = byParent["__orphan"] || [];
  const toggle = (id) => setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));

  const onDragEnd = (result) => {
    const { source, destination, draggableId } = result;
    if (!destination) return;
    if (source.droppableId === destination.droppableId) return; // same heading — no-op
    const newParentId = destination.droppableId === "__orphan" ? "" : destination.droppableId;
    // expand the destination heading so the moved subtopic is visible
    if (destination.droppableId !== "__orphan") setExpanded((prev) => ({ ...prev, [destination.droppableId]: true }));
    onMoveTopic?.(draggableId, newParentId);
  };

  const renderDraggableRow = (topic, index) => (
    <Draggable draggableId={topic.id} index={index} key={topic.id}>
      {(prov, snap) => (
        <div
          ref={prov.innerRef}
          {...prov.draggableProps}
          className={snap.isDragging ? "opacity-80 shadow-md ring-1 ring-[#2E4739]/20 rounded-lg" : ""}
        >
          <div className="flex items-stretch">
            <div
              {...prov.dragHandleProps}
              title="Drag to another heading"
              className="flex w-6 shrink-0 cursor-grab items-center justify-center text-[#C7BFAE] transition-colors hover:text-[#2E4739] active:cursor-grabbing"
            >
              <GripVertical className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <TopicRow
                topic={topic}
                maxFrequency={maxFrequency}
                nextReview={nextReview(topic.id)}
                onChange={onChange}
                onRename={onRenameTopic}
                onDelete={onDeleteTopic}
                indent
              />
            </div>
          </div>
        </div>
      )}
    </Draggable>
  );

  return (
    <DragDropContext onDragEnd={onDragEnd}>
      <div className="overflow-hidden rounded-[22px] border border-[#E2D8C7] bg-white">
        {headings.map((heading) => {
          const children = byParent[heading.id] || [];
          const isOpen = Boolean(expanded[heading.id]);
          return (
            <Droppable droppableId={heading.id} type="subtopic" key={heading.id}>
              {(prov, snap) => (
                <div
                  ref={prov.innerRef}
                  {...prov.droppableProps}
                  className={`border-b border-[#F3EBDE] last:border-0 transition-colors ${
                    snap.isDraggingOver ? "bg-[#F1EADF]/70 ring-2 ring-inset ring-[#2E4739]/30" : ""
                  }`}
                >
                  <HeadingRow
                    heading={heading}
                    children={children}
                    headings={headings}
                    expanded={isOpen}
                    onToggle={() => toggle(heading.id)}
                    onChange={onChange}
                    onRename={onRenameTopic}
                    onMerge={onMergeHeading}
                    onDeleteHeading={onDeleteHeading}
                  />
                  {isOpen && (
                    <div className="divide-y divide-[#F7F1E6] bg-[#FCFAF5]">
                      {children.length === 0 ? (
                        <p className="px-5 py-3 text-[11.5px] text-[#A9A296]">
                          No subtopics yet — drop one here or use “Add subtopics with AI” on the heading.
                        </p>
                      ) : (
                        children.map((topic, index) => renderDraggableRow(topic, index))
                      )}
                      {prov.placeholder}
                    </div>
                  )}
                  {!isOpen && prov.placeholder}
                </div>
              )}
            </Droppable>
          );
        })}

        {orphans.length > 0 && (
          <Droppable droppableId="__orphan" type="subtopic">
            {(prov, snap) => (
              <div
                ref={prov.innerRef}
                {...prov.droppableProps}
                className={`border-b border-[#F3EBDE] last:border-0 transition-colors ${
                  snap.isDraggingOver ? "bg-[#F1EADF]/70 ring-2 ring-inset ring-[#2E4739]/30" : ""
                }`}
              >
                <div className="flex items-center gap-2 bg-[#FBF7F0] px-4 py-2.5">
                  <span className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-[#8A867C]">Ungrouped</span>
                  <span className="font-mono text-[10px] text-[#B9AE9B]">{orphans.length}</span>
                </div>
                <div className="divide-y divide-[#F7F1E6]">
                  {orphans.map((topic, index) => renderDraggableRow(topic, index))}
                  {prov.placeholder}
                </div>
              </div>
            )}
          </Droppable>
        )}
      </div>
    </DragDropContext>
  );
}
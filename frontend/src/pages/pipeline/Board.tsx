// The board with dnd-kit: six columns, cards that can be dragged between and within them (by mouse or
// keyboard), and optimistic moves that roll back with a message if the server refuses.
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  pointerWithin,
  rectIntersection,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type DragOverEvent,
  type CollisionDetection,
  type DragStartEvent,
  type KeyboardCoordinateGetter,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import { arrayMove, sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { useMoveDeal } from "../../api/hooks";
import type { Deal, Pipeline } from "../../api/types";
import { isoDate } from "../../lib/format";
import { STAGES, STAGE_BY_KEY, type Stage } from "../../lib/stages";
import { CardBody } from "./DealCard";
import { Column } from "./Column";
import { applyMove, canDrop, columnOf, layoutOf, type Layout } from "./moves";

function stageOfTarget(layout: Layout, id: UniqueIdentifier | undefined): Stage | null {
  if (id === undefined) return null;
  if (typeof id === "string" && id.startsWith("col:")) return id.slice(4) as Stage;
  return columnOf(layout, Number(id));
}

export function Board({
  board,
  onOpen,
  onAdd,
}: {
  board: Pipeline;
  onOpen: (d: Deal) => void;
  onAdd: (stage: Stage) => void;
}) {
  const move = useMoveDeal();
  const [layout, setLayout] = useState<Layout | null>(null); // only while dragging
  const [activeId, setActiveId] = useState<number | null>(null);
  const justDropped = useRef(0);

  const cardsById = useMemo(() => {
    const map = new Map<number, Deal>();
    board.columns.forEach((c) => c.cards.forEach((d) => map.set(d.id, d)));
    return map;
  }, [board]);

  // Left and right arrows jump to the neighbouring column (if the card may go there); up and down
  // move within the column as dnd-kit's sortable list does.
  const layoutRef = useRef<Layout | null>(null);
  useLayoutEffect(() => {
    layoutRef.current = layout;
  }, [layout]);
  const columnKeys: KeyboardCoordinateGetter = (event, args) => {
    if (event.code !== "ArrowLeft" && event.code !== "ArrowRight") return sortableKeyboardCoordinates(event, args);
    event.preventDefault();
    const { active, droppableRects } = args.context;
    const current = layoutRef.current;
    if (!active || !current) return undefined;
    const id = Number(active.id);
    const from = columnOf(current, id);
    const card = cardsById.get(id);
    if (!from || !card) return undefined;
    const index = STAGES.findIndex((s) => s.key === from) + (event.code === "ArrowRight" ? 1 : -1);
    const to = STAGES[index]?.key;
    if (!to || !canDrop(card.stage, to)) return undefined;
    const rect = droppableRects.get(`col:${to}`);
    return rect ? { x: rect.left, y: rect.top } : undefined;
  };

  // First the column under the pointer (or the card, for the keyboard), then the closest card in it.
  // Plain closestCorners would often pick the column itself, whose top corner sits next to the top card.
  const collisions: CollisionDetection = (args) => {
    const columns = args.droppableContainers.filter((c) => String(c.id).startsWith("col:"));
    const hit =
      (args.pointerCoordinates ? pointerWithin({ ...args, droppableContainers: columns })[0] : undefined) ??
      rectIntersection({ ...args, droppableContainers: columns })[0];
    const current = layoutRef.current;
    if (!hit || !current) return closestCorners(args);
    const stage = String(hit.id).slice(4) as Stage;
    // The dragged card's own slot counts: hovering over it means "stay here".
    const ids = new Set(current[stage]);
    if (ids.size === 0 || (ids.size === 1 && ids.has(Number(args.active.id)))) return [hit];
    return closestCorners({
      ...args,
      droppableContainers: args.droppableContainers.filter((c) => ids.has(Number(c.id))),
    });
  };

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: columnKeys,
      keyboardCodes: { start: ["Space"], cancel: ["Escape"], end: ["Space"] },
    }),
  );

  const current = layout ?? layoutOf(board);
  const active = activeId !== null ? cardsById.get(activeId) : undefined;

  const onDragStart = ({ active }: DragStartEvent) => {
    setActiveId(Number(active.id));
    setLayout(layoutOf(board));
  };

  const onDragOver = ({ active, over }: DragOverEvent) => {
    if (!layout || !over) return;
    const id = Number(active.id);
    const from = columnOf(layout, id);
    const to = stageOfTarget(layout, over.id);
    if (!from || !to || from === to) return;
    const card = cardsById.get(id)!;
    if (!canDrop(card.stage, to)) return; // Won and Lost cards stay in their column
    setLayout((prev) => {
      if (!prev) return prev;
      const source = prev[from].filter((x) => x !== id);
      const target = [...prev[to]];
      const overIndex = typeof over.id === "number" ? target.indexOf(over.id) : -1;
      const below =
        overIndex >= 0 &&
        active.rect.current.translated &&
        active.rect.current.translated.top > over.rect.top + over.rect.height / 2;
      const at = overIndex >= 0 ? overIndex + (below ? 1 : 0) : target.length;
      target.splice(at, 0, id);
      return { ...prev, [from]: source, [to]: target };
    });
  };

  const finish = (event?: { activatorEvent: Event | null }) => {
    setActiveId(null);
    setLayout(null);
    // A pointer drop also fires a click on the card; ignore it. Keyboard drops don't.
    if (!(event?.activatorEvent instanceof KeyboardEvent)) justDropped.current = Date.now();
  };

  const onDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!layout || !over) return finish(event);
    const id = Number(active.id);
    const stage = columnOf(layout, id)!;
    let ids = layout[stage];
    const overStage = stageOfTarget(layout, over.id);
    if (overStage === stage && typeof over.id === "number" && over.id !== id) {
      ids = arrayMove(ids, ids.indexOf(id), ids.indexOf(over.id));
    }
    const index = ids.indexOf(id); // the same as its place among the other cards
    const result = applyMove(board, id, stage, index, isoDate(new Date()));
    finish(event);
    if (!result) return;
    const card = cardsById.get(id)!;
    move.mutate(
      { id, move: result.move, next: result.next },
      {
        onSuccess: () => {
          if (card.stage !== stage) toast.success(`${card.name} moved to ${STAGE_BY_KEY[stage].name}`);
        },
        onError: (e) => toast.error(`${card.name} couldn't be moved. ${e.message}`),
      },
    );
  };

  const announcements: Announcements = {
    onDragStart: ({ active }) => `Picked up ${cardsById.get(Number(active.id))?.name}.`,
    onDragOver: ({ active, over }) => {
      const to = stageOfTarget(current, over?.id);
      return to ? `${cardsById.get(Number(active.id))?.name} is over ${STAGE_BY_KEY[to].name}.` : undefined;
    },
    onDragEnd: ({ active, over }) => {
      const to = stageOfTarget(current, over?.id);
      return to ? `${cardsById.get(Number(active.id))?.name} dropped in ${STAGE_BY_KEY[to].name}.` : "Dropped.";
    },
    onDragCancel: ({ active }) => `Moving ${cardsById.get(Number(active.id))?.name} was cancelled.`,
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collisions}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={(e) => finish(e)}
      accessibility={{
        announcements,
        screenReaderInstructions: {
          draggable:
            "To move a deal, press Space to pick it up. Use the arrow keys to move it, then press Space to drop it, or Escape to cancel. Press Enter to open the deal.",
        },
      }}
    >
      <div className="board" data-testid="board">
        {board.columns.map((column) => (
          <Column
            key={column.stage}
            column={column}
            cards={current[column.stage].map((id) => cardsById.get(id)!).filter(Boolean)}
            onOpen={(d) => {
              if (Date.now() - justDropped.current > 250) onOpen(d);
            }}
            onAdd={() => onAdd(column.stage)}
          />
        ))}
      </div>
      <DragOverlay dropAnimation={null}>
        {active ? (
          <div className="card dragging" data-testid="drag-overlay">
            <CardBody deal={active} />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}

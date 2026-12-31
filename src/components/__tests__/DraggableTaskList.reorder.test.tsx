import type { ReactNode } from "react";
import { act } from "@testing-library/react";
import type { DragEndEvent } from "@dnd-kit/core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import DraggableTaskList from "@/components/DraggableTaskList";
import { MayanCalendarAdapter } from "@/utils/calendar";
import type { TaskReorderItem, TaskWithSubtasks } from "@/services/api";
import type { UUID } from "@/types/primitive";
import { renderWithProviders, setupTranslationMock } from "@test/utils";

const dragState = vi.hoisted(() => ({
  onDragEnd: null as ((event: DragEndEvent) => void | Promise<void>) | null,
}));
const moveMock = vi.hoisted(() => vi.fn());

setupTranslationMock({
  translator: (key, options) => {
    const params = options as Record<string, unknown> | undefined;
    if (key === "draggableTaskList.planningCycle.from" && params?.date) {
      return String(params.date);
    }
    if (key === "draggableTaskList.planningCycle.within") {
      return "";
    }
    return key;
  },
});

vi.mock("@/hooks/useCalendarAdapter", () => ({
  useCalendarAdapter: () => ({
    adapter: new MayanCalendarAdapter(1, 1984, "10-05"),
    calendarSystem: "mayan_13_moon",
    firstDayOfWeek: 1,
    sevenYearAnchorYear: 1984,
    mayanNewYearStart: "10-05",
    loading: false,
  }),
}));

vi.mock("@dnd-kit/core", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@dnd-kit/core")>();
  return {
    ...actual,
    DndContext: ({
      children,
      onDragEnd,
    }: {
      children?: ReactNode;
      onDragEnd?: (event: DragEndEvent) => void | Promise<void>;
    }) => {
      dragState.onDragEnd = onDragEnd ?? null;
      return <>{children}</>;
    },
  };
});

vi.mock("@dnd-kit/sortable", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@dnd-kit/sortable")>();
  return {
    ...actual,
    SortableContext: ({ children }: { children?: ReactNode }) => (
      <>{children}</>
    ),
    useSortable: () => ({
      attributes: {},
      listeners: {},
      setNodeRef: vi.fn(),
      transform: null,
      transition: undefined,
      isDragging: false,
    }),
  };
});

vi.mock("@/services/api/tasks", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/api/tasks")>();
  return {
    ...actual,
    tasksApi: {
      ...actual.tasksApi,
      move: (...args: unknown[]) => moveMock(...args),
    },
  };
});

const buildTask = (overrides: Partial<TaskWithSubtasks>): TaskWithSubtasks => ({
  id: "task-1" as UUID,
  vision_id: null,
  parent_task_id: null,
  content: "Task",
  status: "todo",
  priority: 1,
  display_order: 0,
  planning_cycle_type: null,
  planning_cycle_start_date: null,
  actual_effort_self: 0,
  actual_effort_total: 0,
  notes_count: 0,
  timelogs_count: 0,
  created_at: "2026-08-01T00:00:00Z",
  updated_at: "2026-08-01T00:00:00Z",
  subtasks: [],
  completion_percentage: 0,
  depth: 0,
  ...overrides,
});

const parent = buildTask({ id: "parent" as UUID, content: "Parent" });
const firstChild = buildTask({
  id: "child-1" as UUID,
  parent_task_id: "parent" as UUID,
  content: "Child 1",
});
const secondChild = buildTask({
  id: "child-2" as UUID,
  parent_task_id: "parent" as UUID,
  content: "Child 2",
});
const sibling = buildTask({ id: "sibling" as UUID, content: "Sibling" });
const nestedTasks: TaskWithSubtasks[] = [
  { ...parent, subtasks: [firstChild, secondChild] },
  sibling,
];

const renderList = (
  tasks: TaskWithSubtasks[],
  onTasksReorder: (taskOrders: TaskReorderItem[]) => void | Promise<void>,
  expandedTasks: Set<UUID> = new Set(),
  enableSorting = true,
) =>
  renderWithProviders(
    <DraggableTaskList
      tasks={tasks}
      onEditTask={vi.fn()}
      onDeleteTask={vi.fn()}
      onStatusUpdate={vi.fn()}
      onAddSubtask={vi.fn()}
      onViewTimeRecords={vi.fn()}
      onCreateNote={vi.fn()}
      onViewNotes={vi.fn()}
      onCreateTimeRecord={vi.fn()}
      expandedTasks={expandedTasks}
      onTasksReorder={onTasksReorder}
      enableSorting={enableSorting}
    />,
  );

describe("DraggableTaskList task reorder", () => {
  beforeEach(() => {
    dragState.onDragEnd = null;
    moveMock.mockReset().mockResolvedValue({});
  });

  it("submits only the reordered sibling group for subtasks", async () => {
    const onTasksReorder = vi.fn().mockResolvedValue(undefined);
    renderList(
      nestedTasks,
      onTasksReorder,
      new Set<UUID>(["parent" as UUID]),
    );

    await act(async () => {
      await dragState.onDragEnd?.({
        active: { id: "child-2" },
        over: { id: "child-1" },
      } as unknown as DragEndEvent);
    });

    expect(onTasksReorder).toHaveBeenCalledWith([
      { id: "child-2", display_order: 0 },
      { id: "child-1", display_order: 1 },
    ]);
  });

  it("still submits the reordered root sibling group", async () => {
    const onTasksReorder = vi.fn().mockResolvedValue(undefined);
    renderList(nestedTasks, onTasksReorder);

    await act(async () => {
      await dragState.onDragEnd?.({
        active: { id: "sibling" },
        over: { id: "parent" },
      } as unknown as DragEndEvent);
    });

    expect(onTasksReorder).toHaveBeenCalledWith([
      { id: "sibling", display_order: 0 },
      { id: "parent", display_order: 1 },
    ]);
  });

  it("skips same-level reorder for incomplete partial views", async () => {
    const onTasksReorder = vi.fn().mockResolvedValue(undefined);
    renderList(
      nestedTasks,
      onTasksReorder,
      new Set<UUID>(["parent" as UUID]),
      false,
    );

    await act(async () => {
      await dragState.onDragEnd?.({
        active: { id: "child-2" },
        over: { id: "child-1" },
      } as unknown as DragEndEvent);
    });

    expect(onTasksReorder).not.toHaveBeenCalled();
  });

  it("keeps cross-level moves available when sorting is disabled", async () => {
    const onTasksReorder = vi.fn().mockResolvedValue(undefined);
    renderList(
      nestedTasks,
      onTasksReorder,
      new Set<UUID>(["parent" as UUID]),
      false,
    );

    await act(async () => {
      await dragState.onDragEnd?.({
        active: { id: "sibling" },
        over: { id: "child-1" },
      } as unknown as DragEndEvent);
    });

    expect(moveMock).toHaveBeenCalledWith(
      "sibling",
      undefined,
      "child-1",
      undefined,
      0,
    );
    expect(onTasksReorder).toHaveBeenCalledWith([]);
  });
});

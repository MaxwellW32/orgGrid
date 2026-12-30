import { ChevronRight } from "lucide-react";
import { DeliverableDoneButton, EditDeliverableForm, NewTaskForm } from "@/components/task-forms";
import { ColumnHeads, COLUMNS, TaskTree, WITH_PERSON } from "@/components/task-list";
import { Due } from "@/components/ui";
import { formatMoment, type Day } from "@/lib/dates";
import type { DeliverableRow, TaskRow } from "@/lib/dal/delivery";
import { closedTiming } from "@/lib/delivery";

/**
 * A project's deliverables as one continuous list: each in bold, its tasks set in under it and their subtasks under
 * them. A deliverable folds away; a delivered one starts folded. `people` is who work can go to, for whoever plans it.
 */
export function DeliverableList({ deliverables, today, people, canMove }: { deliverables: DeliverableRow[]; today: Day; people: { id: string; name: string }[] | null; canMove: (task: TaskRow) => boolean }) {
  return (
    <div className={`@container overflow-hidden rounded-b-lg ${WITH_PERSON}`}>
      <ColumnHeads first="Deliverable and its tasks" />
      <ol className="divide-y divide-line">
        {deliverables.map((d) => (
          <li key={d.id}>
            <Deliverable deliverable={d} today={today} people={people} canMove={canMove} />
          </li>
        ))}
      </ol>
    </div>
  );
}

function Deliverable({ deliverable: d, today, people, canMove }: { deliverable: DeliverableRow; today: Day; people: { id: string; name: string }[] | null; canMove: (task: TaskRow) => boolean }) {
  const done = d.state === "done";
  const finished = d.tasks.filter((t) => t.status === "done").length;
  const ready = !done && d.tasks.length > 0 && finished === d.tasks.length;
  const late = done && d.doneAt !== null && closedTiming(d.doneAt, d.dueAtClose) === "late";
  return (
    <details open={!done} id={`deliverable-${d.id}`} className="group scroll-mt-24">
      <summary className="flex list-none items-start bg-page px-4 py-3 text-sm hover:bg-brand-soft [&::-webkit-details-marker]:hidden">
        <ChevronRight aria-hidden size={20} className="mr-1 -ml-0.5 mt-0.5 shrink-0 text-muted transition-transform group-open:rotate-90 motion-reduce:transition-none" />
        <div className={`min-w-0 flex-1 ${COLUMNS}`}>
          {/* The name takes the person's column too, so a long one stays on one line; its owner goes under it. */}
          <div className="min-w-0 @xl:col-span-2">
            <h3 className="text-base break-words">{d.title}</h3>
            <span className="text-muted">Owner: {d.ownerName ?? "nobody yet"}</span>
          </div>
          <div className="pt-0.5 text-right @xl:order-last @xl:text-left">
            {done ? (
              <span className={`badge ${late ? "badge-warn" : "badge-ok"}`}>{late ? "Delivered late" : "Delivered"}</span>
            ) : ready ? (
              <span className="badge badge-brand">Ready to deliver</span>
            ) : (
              <span className="whitespace-nowrap text-muted">{d.tasks.length ? `${finished} of ${d.tasks.length} done` : "No tasks yet"}</span>
            )}
          </div>
          <div className="col-span-2 @xl:col-span-1 @xl:pt-0.5">
            <Due date={d.dueDate} closed={done} today={today} />
          </div>
        </div>
      </summary>
      {d.description || (done && d.doneAt) ? (
        <div className="border-t border-line py-2.5 pr-4 pl-10 text-sm text-muted">
          {d.description ? <p className="whitespace-pre-wrap">{d.description}</p> : null}
          {done && d.doneAt ? <p>Delivered {formatMoment(d.doneAt)}</p> : null}
        </div>
      ) : null}
      <TaskTree tasks={d.tasks} under today={today} canMove={canMove} />
      {people ? (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-line py-2.5 pr-4 pl-10">
          {/* Only once its tasks are done: until then the action would refuse. */}
          {done || finished === d.tasks.length ? <DeliverableDoneButton id={d.id} done={done} primary={ready} /> : null}
          {done ? null : <NewTaskForm deliverableId={d.id} deliverable={d.title} people={people} />}
          <EditDeliverableForm deliverable={d} people={people} />
        </div>
      ) : null}
    </details>
  );
}

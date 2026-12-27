export interface Task {
  id: number;
  title: string;
  done: boolean;
}

export class TaskStore {
  private tasks: Task[] = [];
  private nextId = 1;

  create(title: string): Task {
    const task: Task = { id: this.nextId++, title, done: false };
    this.tasks.push(task);
    return task;
  }

  list(): Task[] {
    return [...this.tasks];
  }

  complete(id: number): Task | undefined {
    const task = this.tasks.find((t) => t.id === id);
    if (task) task.done = true;
    return task;
  }
}

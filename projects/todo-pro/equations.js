export function calculatePricing(hours, rate, baseCost, margin) {
  if (hours < 0 || rate < 0 || baseCost < 0 || margin < 0) {
    throw new Error('Inputs cannot be negative');
  }
  const subtotal = (hours * rate) + baseCost;
  const total = subtotal * (1 + (margin / 100));
  return Math.round(total * 100) / 100;
}

export function validateTask(task) {
  if (!task || typeof task.title !== 'string' || task.title.trim() === '') {
    return false;
  }
  return true;
}

export function calculateTaskStats(tasks) {
  if (!Array.isArray(tasks)) {
    return { total: 0, completed: 0, pending: 0 };
  }
  const total = tasks.length;
  const completed = tasks.filter(t => t.completed).length;
  const pending = total - completed;
  return { total, completed, pending };
}

export function filterTasks(tasks, filterType) {
  if (!Array.isArray(tasks)) return [];
  if (filterType === 'completed') {
    return tasks.filter(t => t.completed);
  }
  if (filterType === 'pending') {
    return tasks.filter(t => !t.completed);
  }
  return tasks;
}
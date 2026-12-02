const { cpus, totalmem, freemem } = require('node:os');
const { setTimeout } = require('node:timers/promises');

function cpuTimes() {
  return cpus().reduce((sum, cpu) => {
    sum.idle += cpu.times.idle;
    sum.total += Object.values(cpu.times).reduce((a, b) => a + b, 0);
    return sum;
  }, { idle: 0, total: 0 });
}
exports.resources = async () => {
  const before = cpuTimes();
  await setTimeout(100);
  const after = cpuTimes();
  const delta = after.total - before.total;
  return { cpuUsage: delta > 0 ? Math.round(100 * (1 - (after.idle - before.idle) / delta)) : null,
    memoryUsage: Math.round(100 * (1 - freemem() / totalmem())) };
};

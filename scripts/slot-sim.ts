// 老虎机公平性模拟（开发用，不进入游戏）：npm run sim:slot -- 1000000
// 每台机器用真正的引擎与加密随机数转动；逐转核对；与精确的理论返还率比较。发现问题或偏差过大时以非零状态退出。
import { SLOT_MACHINE_IDS } from '../src/core/slot/types';
import { chiLimit, formatSlotReport, simulateSlot } from '../src/core/slot/simulate';

const spins = Math.max(1, Number(process.argv[2] ?? 200_000) || 200_000);
let bad = 0;
const t = Date.now();
for (const id of SLOT_MACHINE_IDS) {
  const r = simulateSlot(id, spins);
  console.log(formatSlotReport(r));
  const skew = Math.abs(r.z) > 4.5 || r.chi.some((c, k) => c > chiLimit(r.chiDf[k]));
  if (r.problems.length) bad++;
  if (skew) {
    console.log('  ⚠️ 偏差超过临界值。随机系统偶尔也会出现，请再跑一次确认是否持续出现。');
    bad++;
  }
}
console.log(`用时 ${((Date.now() - t) / 1000).toFixed(1)} 秒`);
process.exit(bad ? 1 : 0);

// 一台老虎机现在的外观（节日季时是这台机器自己的节日版本）。纯外观：转轮、符号、赔付表、随机数不变。
import type { SlotMachineId } from '../../core/slot/types';
import { useSeason } from '../../store/seasonStore';
import { machineLook, type MachineLook } from './profiles';

export function useMachineLook(id: SlotMachineId): MachineLook {
  const season = useSeason((s) => s.active);
  return machineLook(id, season);
}

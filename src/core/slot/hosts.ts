// 每台机器旁边站着的动物（使用现有的动物与外观系统、现有的庄家角色，不新增模型）。
// 性格只决定台词、表情与动作节奏；引擎根本不知道是谁站在机器旁边。
import { DEFAULT_ANIMAL, type AnimalConfig, type PlayerProfile, type Species } from '../player/profile';
import type { SlotMachineId } from './types';

export type SlotHostTag = 'lion' | 'fox' | 'panda' | 'tiger' | 'moon';

export interface SlotHost {
  tag: SlotHostTag;
  species: Species;
  name: string;
  trait: string;
  animal: AnimalConfig;
}

const dress = (species: Species, patch: Partial<AnimalConfig>): AnimalConfig => ({ ...DEFAULT_ANIMAL, species, ...patch });

export const SLOT_HOSTS: Record<SlotMachineId, SlotHost> = {
  'royal-lion': {
    tag: 'lion',
    species: 'lion',
    name: '金鬃',
    trait: '威严 · 沉稳 · 王者气度',
    animal: dress('lion', { outfit: 'suit', outfitColor: '#1d1d24', hat: 'crown', accessory: 'goldchain', expression: 'cool', eyebrows: 'thick', mouth: 'flat' }),
  },
  'fox-fortune': {
    tag: 'fox',
    species: 'fox',
    name: '赤尾先生',
    trait: '聪明 · 爱捉弄人 · 神秘',
    animal: dress('fox', { outfit: 'suit', outfitColor: '#264653', accessory: 'bowtie', expression: 'mischief', eyeColor: 'gold', mouth: 'grin' }),
  },
  'panda-bamboo': {
    tag: 'panda',
    species: 'panda',
    name: '墨团',
    trait: '慢悠悠 · 可爱 · 心平气和',
    animal: dress('panda', { outfit: 'gown', outfitColor: '#2a9d8f', accessory: 'necklace', expression: 'happy', mouth: 'smile' }),
  },
  'tiger-rush': {
    tag: 'tiger',
    species: 'tiger',
    name: '虎爷',
    trait: '霸气 · 急性子 · 充满力量',
    animal: dress('tiger', { outfit: 'racer', outfitColor: '#e84a5f', accessory: 'goldchain', expression: 'cool', eyebrows: 'angry', mouth: 'grin' }),
  },
  'dark-moon': {
    tag: 'moon',
    species: 'wolf',
    name: '夜影',
    trait: '冷静 · 话少 · 目光锐利',
    animal: dress('wolf', { outfit: 'suit', outfitColor: '#1d1d24', furColor: 'black', eyeColor: 'red', accessory: 'tie', expression: 'normal', eyebrows: 'angry', mouth: 'flat' }),
  },
};

export function slotHostProfile(id: SlotMachineId): { profile: PlayerProfile; trait: string } {
  const h = SLOT_HOSTS[id];
  return { profile: { name: h.name, animal: h.animal }, trait: h.trait };
}

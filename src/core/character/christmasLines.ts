// 圣诞季的台词池：同一套台词系统（挑选、冷却、去重、优先级、脏话分级、性格区分）里多一批只在圣诞季说的话。
// 每只动物还是自己的性格：狮子说“圣诞快乐。”，狐狸阴阳怪气，熊猫没睡醒，老虎直接爆。
// 带劲的版本照样按玩家的脏话设置显示（关闭时是干净的说法）。只骂局面与运气，不骂人身。
import type { DialogueEvent, DialogueLine } from './dialogue';
import type { AnimalEmotion, SpeechStyle } from './voice';
import type { SpicyText } from './profanity';
import type { Species } from '../player/profile';

type Spice = { m?: string; d?: string; s?: string; e?: string };
/** flags：t = 挑衅（玩家可关闭） */
const C = (text: string, emotion: AnimalEmotion, v: Spice = {}, flags = '', only?: Species[]): DialogueLine => {
  const x: SpicyText = {};
  if (v.m) x.mild = v.m;
  if (v.d) x.medium = v.d;
  if (v.s) x.strong = v.s;
  if (v.e) x.extreme = v.e;
  return { text, emotion, season: 'christmas', ...(Object.keys(x).length ? { x } : {}), ...(flags.includes('t') ? { taunt: true } : {}), ...(only ? { only } : {}) };
};

type Table = Partial<Record<DialogueEvent, DialogueLine[]>>;
const LION: Species[] = ['lion'];
const TIGER: Species[] = ['tiger'];
const DRAGON: Species[] = ['dragon'];
const PANDA: Species[] = ['panda'];
const FOX: Species[] = ['fox'];

export const CHRISTMAS_LINES: Record<SpeechStyle, Table> = {
  cool: {
    greet: [C('……圣诞快乐。', 'neutral'), C('外面在下雪。……开始吧。', 'neutral')],
    win: [C('……圣诞礼物，我收下了。', 'confident', {}, 't')],
    lose: [C('……这就是圣诞奇迹？', 'frustrated', { m: '……见鬼的圣诞奇迹。', d: '……妈的，圣诞奇迹。', s: '……操。圣诞奇迹。' })],
    react_taunt: [C('……圣诞好运救不了你。', 'confident', { s: '……圣诞好运他妈的救不了你。' }, 't')],
    bjd_greet: [C('……圣诞夜。下注吧。', 'neutral')],
    bacd_greet: [C('……雪夜的牌靴。请下注。', 'neutral')],
  },
  regal: {
    greet: [C('圣诞快乐。开始吧。', 'confident', {}, '', LION), C('冲啊！圣诞时间！', 'excited', { s: '冲啊！他妈的圣诞时间！', e: "LET'S GO！圣诞时间！" }, '', TIGER), C('圣诞快乐。', 'confident', {}, '', LION), C('圣诞夜！今晚这张桌子归我！', 'excited', { s: '圣诞夜！他妈的，今晚归我！' }, '', TIGER), C('……凡人的节日。也好。', 'neutral', {}, '', DRAGON)],
    win: [C('这份圣诞礼物，我收下了。', 'triumphant', {}, 't', LION), C('圣诞快乐！拿来！', 'triumphant', { d: '圣诞快乐！卧槽，拿来！', s: '圣诞快乐！他妈的拿来！' }, '', TIGER)],
    win_big: [C('……圣诞快乐。对我来说。', 'triumphant', { s: '……Fuck yeah。圣诞快乐。' }, '', LION), C('冲啊！圣诞夜！', 'triumphant', { d: '卧槽！圣诞夜！', s: '我操！圣诞夜！', e: "LET'S FUCKING GO！圣诞夜！" }, '', TIGER)],
    lose: [C('……连圣诞老人都不站我这边。', 'frustrated', { d: '……妈的，连圣诞老人都不站我这边。', s: '……操。圣诞老人也不站我这边。' }, '', LION), C('这就是圣诞奇迹？！', 'furious', { m: '这就是见鬼的圣诞奇迹？！', d: '妈的，这就是圣诞奇迹？！', s: '操！这就是圣诞奇迹？！' }, '', TIGER)],
    react_taunt: [C('你真以为圣诞老人站在你那边？', 'sarcastic', { s: '你他妈真以为圣诞老人站你那边？' }, 't', LION), C('圣诞快乐。现在，输吧。', 'confident', { s: '圣诞快乐。现在他妈的输吧。' }, 't', TIGER)],
    bjd_greet: [C('圣诞快乐。让我看看你有什么。', 'confident')],
    bacd_greet: [C('圣诞夜的牌桌。请下注。', 'confident')],
  },
  smug: {
    greet: [C('圣诞快乐。别输得太难看。', 'sarcastic', {}, 't'), C('哼，圣诞毛衣挺适合我的吧？', 'confident')],
    win: [C('圣诞礼物？谢了～', 'amused', {}, 't')],
    lose: [C('……圣诞节还输，真丢人。', 'annoyed', { m: '……见鬼，圣诞节还输。', d: '……妈的，圣诞节还输。', s: '……圣诞节还输，真他妈丢人。' })],
    react_taunt: [C('圣诞好运？就这？', 'sarcastic', { s: '圣诞好运？就他妈这？' }, 't')],
    bjd_greet: [C('圣诞快乐。手别抖。', 'sarcastic', {}, 't')],
  },
  mysterious: {
    greet: [C('圣诞好运？呵……', 'amused', {}, '', FOX), C('雪夜……最适合偷偷赢一把。', 'amused')],
    win: [C('呵，圣诞好运，被我拿走了～', 'amused', {}, 't')],
    win_big: [C('哦……太好了。', 'triumphant', { d: '哦……卧槽，太好了。', s: '哦……他妈的太好了。', e: 'Oh... fuck yes。' })],
    lose: [C('吼吼……唉。', 'frustrated', { d: '吼吼……妈的。', s: 'Ho ho……操。' })],
    react_taunt: [C('圣诞老人可不会帮你作弊哦～', 'amused', {}, 't'), C('呵……圣诞好运可不站在你那边。', 'sarcastic', {}, 't', FOX)],
  },
  friendly: {
    greet: [C('圣诞快乐！大家玩得开心！', 'happy'), C('下雪啦！圣诞快乐！', 'excited')],
    win: [C('圣诞快乐！谢谢大家！', 'happy')],
    lose: [C('没关系！圣诞节嘛！', 'happy', { m: '该死！不过没关系，圣诞节嘛！' })],
  },
  nervous: {
    greet: [C('圣、圣诞快乐！', 'nervous'), C('雪、雪好大……圣诞快乐！', 'nervous')],
    win: [C('圣诞奇迹！真的有！', 'shocked', { d: '卧槽！圣诞奇迹！', s: '我操！圣诞奇迹！' })],
    lose: [C('圣、圣诞节也不放过我……', 'afraid', { d: '圣、圣诞节也不放过我——卧槽……', s: '操……圣诞节也不放过我……' })],
  },
  heavy: {
    greet: [C('圣诞快乐……我还没睡醒。', 'neutral', {}, '', PANDA), C('兄弟，圣诞节，放轻松。', 'happy', {}, '', PANDA), C('嗯……圣诞快乐。', 'happy')],
    win: [C('嘿嘿……圣诞礼物。', 'happy')],
    lose: [C('……圣诞节也这样吗。唉。', 'defeated', { m: '……见鬼，圣诞节也这样。', d: '……妈的，圣诞节也这样。', s: '……Ah... shit。圣诞节也这样。' }, '', PANDA)],
    react_taunt: [C('……圣诞节，别吵。', 'annoyed', { s: '……圣诞节，他妈的别吵。' }, 't', PANDA)],
  },
  playful: {
    greet: [C('圣诞快乐！打雪仗吗？！', 'excited'), C('叮叮当！开牌开牌！', 'excited')],
    win: [C('哈哈！圣诞礼物都是我的！', 'triumphant', { d: '哈哈！卧槽，圣诞礼物都是我的！', s: '哈哈！他妈的全是我的！' }, 't')],
    win_big: [C('圣诞奇迹！！', 'triumphant', { d: '卧槽！！圣诞奇迹！！', s: '我操！！圣诞奇迹！！', e: 'HOLY SHIT！！圣诞奇迹！！' })],
    lose: [C('吼吼……啊？！', 'shocked', { d: '吼吼……卧槽？！', s: 'Ho ho……操？！' })],
    react_taunt: [C('哈？圣诞老人把你的牌也送错了吧！', 'amused', {}, 't')],
  },
};

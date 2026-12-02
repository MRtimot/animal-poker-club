// 老虎机台词：每台机器的动物有自己的一套（同一套挑选、冷却、优先级、去重：DialogueDirector）。
// 台词只评论已经停下、看得见的转轮，绝不暗示“快要中了 / 输了几次就该赢了”，也不催促玩家继续转。
import type { DialogueLine } from '../character/dialogue';
import type { AnimalEmotion, SpeechStyle } from '../character/voice';
import type { SlotHostTag } from './hosts';

export type SlotMoment = 'greet' | 'spin' | 'suspense' | 'win' | 'big' | 'epic' | 'lose';
export type SlotDialogueEvent = `slot_${SlotHostTag}_${SlotMoment}`;

const TAGS: SlotHostTag[] = ['lion', 'fox', 'panda', 'tiger', 'moon'];
const MOMENTS: SlotMoment[] = ['greet', 'spin', 'suspense', 'win', 'big', 'epic', 'lose'];
const MOMENT_NAME: Record<SlotMoment, string> = { greet: '开场', spin: '开始转动', suspense: '最后一列的悬念', win: '中奖', big: '大奖', epic: '巨奖 / 史诗大奖', lose: '没有中奖' };
const HOST_NAME: Record<SlotHostTag, string> = { lion: '狮王御宝', fox: '狐运午夜', panda: '竹影熊猫', tiger: '猛虎疾风', moon: '暗月' };
const PRIORITY: Record<SlotMoment, 0 | 1 | 2 | 3> = { greet: 1, spin: 0, suspense: 1, win: 1, big: 2, epic: 3, lose: 0 };

export const slotEvent = (tag: SlotHostTag, m: SlotMoment): SlotDialogueEvent => `slot_${tag}_${m}`;

const L = (text: string, emotion: AnimalEmotion): DialogueLine => ({ text, emotion });

const LINES: Record<SlotHostTag, Record<SlotMoment, DialogueLine[]>> = {
  lion: {
    greet: [L('欢迎来到狮王的宝库。', 'confident'), L('坐吧。今晚由我看守这台机器。', 'confident')],
    spin: [L('转吧。', 'neutral'), L('让转轮说话。', 'confident')],
    suspense: [L('……最后一列。', 'neutral'), L('别眨眼。', 'confident')],
    win: [L('不错，收下吧。', 'happy'), L('王者的赏赐。', 'confident')],
    big: [L('好！这才配得上这台机器。', 'excited'), L('金光满堂！', 'excited')],
    epic: [L('王冠为你而亮！', 'excited'), L('整座宝库都在发光！', 'excited')],
    lose: [L('宝库今天很安静。', 'neutral'), L('转轮没有回应。', 'neutral')],
  },
  fox: {
    greet: [L('午夜好……想看看月亮会给你什么吗？', 'confident'), L('月亮已经升起来了。', 'neutral')],
    spin: [L('嘘……看好了。', 'happy'), L('转吧，小心别被我骗了～', 'sarcastic')],
    suspense: [L('月亮在看着你呢……', 'confident'), L('嗯？有意思……', 'surprised')],
    win: [L('呵，你抓到我的尾巴了。', 'happy'), L('小小的奖励～', 'happy')],
    big: [L('哎呀，被你识破了！', 'surprised'), L('狐火烧起来了！', 'excited')],
    epic: [L('这一夜……归你了。', 'excited'), L('连我都没想到！', 'surprised')],
    lose: [L('呵，什么也没有～', 'sarcastic'), L('月亮躲起来了。', 'neutral')],
  },
  panda: {
    greet: [L('嗯……欢迎，慢慢玩。', 'happy'), L('竹林很安静，坐吧……', 'neutral')],
    spin: [L('转……慢慢来。', 'neutral'), L('嗯……看看。', 'neutral')],
    suspense: [L('唔……再等等……', 'confused'), L('嗯？好像……', 'surprised')],
    win: [L('嘿嘿……有了。', 'happy'), L('一点点，也很好。', 'happy')],
    big: [L('哇……好多竹叶……', 'excited'), L('嘿嘿，开心。', 'happy')],
    epic: [L('……整片竹林都亮了！', 'excited'), L('哇……太好了……', 'excited')],
    lose: [L('没关系……喝口茶。', 'neutral'), L('嗯……这一转是空的。', 'disappointed')],
  },
  tiger: {
    greet: [L('这台机器很快，跟上！', 'confident'), L('准备好了就按！', 'confident')],
    spin: [L('冲！', 'excited'), L('快！', 'excited')],
    suspense: [L('最后一下！', 'excited'), L('看好了！', 'confident')],
    win: [L('这才对！', 'happy'), L('拿去！', 'confident')],
    big: [L('吼——！好！', 'excited'), L('这就是力量！', 'excited')],
    epic: [L('整片丛林都在吼！', 'excited'), L('猛虎出笼！', 'excited')],
    lose: [L('哼，不够劲。', 'angry'), L('空的！', 'angry')],
  },
  moon: {
    greet: [L('……月亮出来了。', 'neutral'), L('坐下。别出声。', 'confident')],
    spin: [L('听。', 'neutral'), L('转轮在低语。', 'neutral')],
    suspense: [L('心跳声，听见了吗？', 'confident'), L('安静……', 'neutral')],
    win: [L('……还算走运。', 'neutral'), L('嗯。', 'neutral')],
    big: [L('血月……亮了。', 'surprised'), L('有意思。', 'confident')],
    epic: [L('黑夜……选中了你。', 'excited'), L('连月亮都在看你。', 'surprised')],
    lose: [L('黑夜吞掉了它。', 'neutral'), L('什么也没有。', 'neutral')],
  },
};

/**
 * 带劲的版本（干净版 + 轻度 / 中度 / 重度 / 极端，按玩家的脏话设置显示，见 character/profanity.ts）。
 * 同样只对看得见的结果说话：最后一列的悬念只是情绪（“操……”），绝不说“差一点 / 再来一次 / 下一转就中”。
 */
const S = (text: string, emotion: AnimalEmotion, m?: string, d?: string, st?: string, e?: string): DialogueLine => ({
  text,
  emotion,
  x: { ...(m ? { mild: m } : {}), ...(d ? { medium: d } : {}), ...(st ? { strong: st } : {}), ...(e ? { extreme: e } : {}) },
});

const SPICY: Record<SlotHostTag, Partial<Record<SlotMoment, DialogueLine[]>>> = {
  // 狮王：低沉、威严，骂得少
  lion: {
    lose: [S('……空的。', 'frustrated', '……见鬼。', '……妈的。', '……操。')],
    big: [S('……好。', 'triumphant', undefined, '……卧槽。好。', '……他妈的，好。', '……Fuck yeah。')],
    epic: [S('王冠……亮了。', 'shocked', '见鬼……王冠亮了。', '卧槽……王冠亮了。', '我操……王冠亮了。', 'Holy shit……王冠亮了。')],
  },
  // 狐运：阴阳怪气、调皮
  fox: {
    lose: [S('呵，空空如也～', 'amused', '呵，见鬼，空空如也～', '呵，妈的，空的～', '呵……Well, shit～')],
    suspense: [S('哦？……', 'surprised', '哦？见鬼……', '哦？卧槽……', '哦？他妈的……')],
    big: [S('哎呀呀！', 'shocked', '哎呀，见鬼！', '卧槽，哎呀呀！', '我操，被你抓到了！', 'What the fuck？！被你抓到了！')],
    epic: [S('这……我都没想到！', 'shocked', '见鬼，我都没想到！', '卧槽，我都没想到！', '我操，我都没想到！', 'WHAT THE FUCK？！')],
  },
  // 竹影熊猫：慢悠悠，难得一句
  panda: {
    lose: [S('……唉。', 'defeated', '……见鬼。', '……妈的。', '……Ah... shit。')],
    epic: [S('……哇。', 'shocked', '……我的天。', '……卧槽。', '……我操。')],
  },
  // 猛虎疾风：爆、快、攻击性
  tiger: {
    lose: [S('啧！', 'annoyed', '该死！', '妈的！', '操！'), S('空的！', 'frustrated', '见鬼，空的！', '妈的，空的！', '操，又是空的！', '操他妈的，空的！')],
    suspense: [S('来啊！', 'excited', '来啊！见鬼！', '来啊！妈的！', '来啊！他妈的！', 'Come on！他妈的！')],
    big: [S('好！！', 'triumphant', '该死的好！', '卧槽！好！！', '我操！！好！！', "LET'S FUCKING GO！！")],
    epic: [S('吼——！！', 'triumphant', '见鬼了！吼——！', '卧槽！！吼——！', '我操！！吼——！！', 'HOLY FUCKING SHIT！！')],
  },
  // 暗月：安静、黑暗；有时只说一个字，然后沉默
  moon: {
    lose: [S('……嗯。', 'neutral', '……见鬼。', '……妈的。', '……操。')],
    big: [S('……嗯。', 'surprised', undefined, '……卧槽。', '……操。')],
    epic: [S('……呵。', 'shocked', '……见鬼。', '……卧槽。', '……我操。')],
  },
};

/** 圣诞季：每台机器的动物各自的节日台词（只在圣诞季说；同样只评论看得见的结果） */
const X = (text: string, emotion: AnimalEmotion, m?: string, d?: string, st?: string, e?: string): DialogueLine => ({ ...S(text, emotion, m, d, st, e), season: 'christmas' });
const P = (text: string, emotion: AnimalEmotion): DialogueLine => ({ text, emotion, season: 'christmas' });
const CHRISTMAS: Record<SlotHostTag, Partial<Record<SlotMoment, DialogueLine[]>>> = {
  lion: {
    greet: [P('圣诞快乐。皇家宝库为你点亮了。', 'confident')],
    big: [X('圣诞的金光！', 'triumphant', undefined, '卧槽，圣诞的金光！', '他妈的，圣诞的金光！')],
    epic: [X('王冠……在雪里发光。', 'shocked', '见鬼，王冠在发光。', '卧槽……王冠在发光。', '我操……王冠在发光。')],
  },
  fox: {
    greet: [P('圣诞好运？呵……试试看吧。', 'amused')],
    big: [X('哦……太好了。', 'triumphant', undefined, '哦……卧槽，太好了。', '哦……他妈的太好了。', 'Oh... fuck yes。')],
    lose: [P('呵，圣诞老人今晚很忙～', 'amused')],
  },
  panda: {
    greet: [P('圣诞快乐……我还没睡醒……', 'neutral')],
    big: [P('哇……下雪了，还中奖了……', 'happy')],
  },
  tiger: {
    greet: [X('圣诞夜！冲！', 'excited', undefined, '圣诞夜！卧槽，冲！', '圣诞夜！他妈的冲！')],
    big: [X('圣诞快乐！！', 'triumphant', undefined, '卧槽！圣诞快乐！！', '我操！！圣诞快乐！！', "LET'S FUCKING GO！！")],
  },
  moon: {
    greet: [P('……黑色的圣诞夜。坐下。', 'neutral'), P('雪静静地下……直到有人输。', 'neutral')],
    lose: [X('……雪，把它埋了。', 'neutral', '……见鬼。雪把它埋了。', '……妈的。', '……操。')],
    epic: [P('……血月下的圣诞。', 'shocked')],
  },
};

type Table = Partial<Record<SlotDialogueEvent, DialogueLine[]>>;
const TABLE: Table = Object.fromEntries(TAGS.flatMap((t) => MOMENTS.map((m) => [slotEvent(t, m), [...LINES[t][m], ...(SPICY[t][m] ?? []), ...(CHRISTMAS[t][m] ?? [])]]))) as Table;

/** 每种说话风格都用同一份（台词属于机器的角色，而不是风格） */
export const SLOT_DIALOGUE: Record<SpeechStyle, Table> = Object.fromEntries(
  (['cool', 'regal', 'smug', 'mysterious', 'friendly', 'nervous', 'heavy', 'playful'] as SpeechStyle[]).map((s) => [s, TABLE]),
) as Record<SpeechStyle, Table>;

export const SLOT_DIALOGUE_NAME = Object.fromEntries(TAGS.flatMap((t) => MOMENTS.map((m) => [slotEvent(t, m), `老虎机 ${HOST_NAME[t]}：${MOMENT_NAME[m]}`]))) as Record<SlotDialogueEvent, string>;
export const SLOT_DIALOGUE_PRIORITY = Object.fromEntries(TAGS.flatMap((t) => MOMENTS.map((m) => [slotEvent(t, m), PRIORITY[m]]))) as Record<SlotDialogueEvent, 0 | 1 | 2 | 3>;

// 带劲的台词（粗口 / 垃圾话 / 破防）：每句都有干净版与各个强度的版本，由 profanity.ts 按玩家设置选用。
// 接在 dialogue.ts 每个事件原有台词的后面，用同一套挑选、冷却、去重与优先级。
//
// 写法原则：
// - 骂的是局面、牌、运气，不骂人身；不涉及任何身份、种族、性别、外貌，没有威胁。
// - 短。真人爆粗口是一两个词，不是一段话：“……操。”比“我现在非常生气”自然得多。
// - 同一种说话风格里，用 only 区分性格（狮子冷、老虎爆）。
// - 干净版本身也要是一句自然的话（关闭脏话的玩家听到的就是它）。
import type { DialogueEvent, DialogueLine } from './dialogue';
import type { AnimalEmotion, SpeechStyle } from './voice';
import type { SpicyText } from './profanity';
import type { Species } from '../player/profile';

type Spice = { m?: string; d?: string; s?: string; e?: string };
/** flags：t = 挑衅（玩家可关闭），s = 牌好时（输了就是“爆冷”），w = 牌差时 */
const X = (text: string, emotion: AnimalEmotion, v: Spice, flags = '', only?: Species[]): DialogueLine => {
  const x: SpicyText = {};
  if (v.m) x.mild = v.m;
  if (v.d) x.medium = v.d;
  if (v.s) x.strong = v.s;
  if (v.e) x.extreme = v.e;
  return {
    text,
    emotion,
    x,
    ...(flags.includes('t') ? { taunt: true } : {}),
    ...(flags.includes('s') ? { when: 'strong' as const } : flags.includes('w') ? { when: 'weak' as const } : {}),
    ...(only ? { only } : {}),
  };
};

type Table = Partial<Record<DialogueEvent, DialogueLine[]>>;

const LION: Species[] = ['lion'];
const TIGER: Species[] = ['tiger'];
const DRAGON: Species[] = ['dragon'];
const PANDA: Species[] = ['panda'];
const BEAR_KOALA: Species[] = ['bear', 'koala'];
const MONKEY: Species[] = ['monkey'];
const FROG: Species[] = ['frog'];
const FOX: Species[] = ['fox'];
const RACCOON: Species[] = ['raccoon'];

export const SPICY_LINES: Record<SpeechStyle, Table> = {
  // 🐺 狼 / 🐧 企鹅：一个字就够。企鹅的上限只到“见鬼”。
  cool: {
    react_taunt: [X('……说完了？', 'annoyed', { d: '……说完了？妈的。', s: '……说完了？操。' }, 't'), X('……继续说。', 'confident', { s: '……继续他妈的说。' }, 't')],
    lose: [
      X('……行。', 'frustrated', { m: '……见鬼。', d: '……妈的。', s: '……操。' }),
      X('……记住了。', 'angry', { m: '……该死。记住了。', d: '……妈的，记住了。', s: '……操。我记住你了。' }),
      X('……不可能。', 'shocked', { m: '……这都能输？见鬼。', d: '……这都能输？妈的。', s: '……这他妈都能输？', e: '……操他妈的，这都能输？' }, 's'),
    ],
    fold: [X('……这牌没法打。', 'annoyed', { m: '……什么鬼牌。', d: '……垃圾牌。', s: '……这他妈什么牌。' }, 'w')],
    react_allin: [X('……哦？', 'surprised', { m: '……见鬼。', d: '……卧槽。', s: '……操，来真的？' })],
    win_big: [X('……都是我的。', 'triumphant', { d: '……该是我的，妈的，终于。', s: '……他妈的，终于。' })],
    bj_bust: [X('……爆了。', 'frustrated', { m: '……见鬼，爆了。', d: '……妈的。', s: '……操。' })],
    bj_lose: [X('……啧。', 'annoyed', { m: '……该死。', d: '……妈的。', s: '……操。' })],
    bj_blackjack: [X('……二十一。', 'confident', { d: '……卧槽，二十一。', s: '……他妈的，漂亮。' })],
    bjd_player_bj: [X('……天生的。', 'surprised', { m: '……见鬼。', d: '……卧槽。' })],
    bac_lose: [X('……没了。', 'frustrated', { m: '……见鬼。', d: '……妈的。', s: '……操。' })],
    bac_push: [X('……和？', 'annoyed', { m: '……和？搞什么。', d: '……和？扯淡。', s: '……他妈的，和局？' })],
  },

  // 🦁 狮子：低沉冷静的压迫感；🐯 老虎：爆发；🐉 龙：古老、克制
  regal: {
    react_taunt: [X('趁现在，好好享受吧。', 'confident', { s: '他妈的，趁现在好好享受吧。' }, 't', LION), X('接着说啊。', 'angry', { d: '妈的，接着说啊。', s: '你他妈接着说啊。', e: '接着说啊！我他妈要把你打穿！' }, 't', TIGER), X('……凡人。', 'sarcastic', { d: '……该死的凡人。' }, 't', DRAGON)],
    lose: [
      X('……我低估你了。', 'frustrated', { m: '……该死。我低估你了。', d: '……妈的。我低估你了。', s: '……操。我低估你了。' }, '', LION),
      X('……你在开玩笑吧。', 'shocked', { m: '……你在开玩笑吧？见鬼。', d: '……开玩笑吧？妈的。', s: '……你他妈在逗我吧。', e: '……操他妈的，你在逗我。' }, 's', LION),
      X('可恶！', 'furious', { m: '该死！', d: '妈的！', s: '操！', e: '操他妈的！' }, '', TIGER),
      X('我还没完！', 'furious', { m: '我还没完，见鬼！', d: '妈的，我还没完！', s: '我他妈还没完！', e: "I'm not fucking done！我他妈还没完！" }, '', TIGER),
      X('这都能输？！', 'shocked', { m: '这都能输？！见鬼！', d: '卧槽，这都能输？！', s: '我操，这他妈都能输？！', e: '操他妈的！这都能输？！' }, 's', TIGER),
      X('……凡人的运气。', 'frustrated', { m: '……该死的运气。', d: '……该死的运气。' }, '', DRAGON),
    ],
    fold: [
      X('这什么牌……', 'annoyed', { m: '这什么鬼牌……', d: '这什么破牌……', s: '这他妈什么牌……' }, 'w', LION),
      X('什么烂牌！', 'annoyed', { m: '什么鬼牌！', d: '妈的，烂牌！', s: '操，什么烂牌！' }, 'w', TIGER),
    ],
    react_allin: [
      X('……哦，你认真的？', 'surprised', { d: '……卧槽，你认真的？', s: '……操。你认真的？' }, '', LION),
      X('来啊！', 'excited', { m: '来啊，见鬼！', d: '来啊！妈的谁怕谁！', s: '来啊！他妈的谁怕谁！', e: 'Come on！他妈的来啊！' }, 't', TIGER),
    ],
    react_raise: [X('你就这点本事？', 'confident', { d: '就这？妈的，你就这点本事？', s: '你他妈就这点本事？' }, 't', TIGER)],
    win_big: [
      X('我早就知道。', 'triumphant', { d: '妈的，我早就知道。', s: '我他妈早就知道。', e: 'Fuck yeah. 我早就知道。' }, '', LION),
      X('好！！', 'triumphant', { m: '好！该死的好！', d: '卧槽！好！！', s: '我操！！这他妈才叫赢！', e: "LET'S FUCKING GO！！" }, '', TIGER),
    ],
    win: [
      X('太容易了。', 'confident', { d: '太容易了，妈的。', s: '太他妈容易了。' }, 't', LION),
      X('就这样！', 'excited', { d: '卧槽，就这样！', s: '他妈的，就这样！', e: 'Fuck yeah！就这样！' }, '', TIGER),
    ],
    bluff_win: [X('被吓跑了？', 'confident', { d: '妈的，被吓跑了？', s: '你他妈被吓跑了？' }, 't', TIGER)],
    bj_bust: [
      X('……爆了。', 'frustrated', { m: '……该死。', d: '……妈的。', s: '……操。' }, '', LION),
      X('爆了？！', 'furious', { m: '爆了？！该死！', d: '妈的，爆了？！', s: '操！爆了？！', e: '操他妈的！又爆了！' }, '', TIGER),
    ],
    bj_lose: [X('哼。', 'annoyed', { m: '哼，见鬼。', d: '妈的。', s: '操。' }, '', TIGER)],
    bj_blackjack: [
      X('……二十一。理所当然。', 'triumphant', { s: '……Fuck yeah。理所当然。' }, '', LION),
      X('黑杰克！', 'triumphant', { d: '卧槽！黑杰克！', s: '他妈的！黑杰克！', e: "黑杰克！LET'S FUCKING GO！" }, '', TIGER),
    ],
    bjd_player_bj: [X('……天生二十一？', 'shocked', { d: '……卧槽，天生二十一？', s: '……操。天生二十一？' }, '', LION)],
    bjd_bust: [X('……这次让你。', 'frustrated', { m: '……见鬼，爆了。', d: '……妈的，爆了。', s: '……操，庄家也会爆。' }, '', LION)],
    bac_lose: [
      X('……这一局不算。', 'frustrated', { m: '……该死。', d: '……妈的。', s: '……操。' }, '', LION),
      X('可恶！', 'furious', { m: '该死！', d: '妈的！', s: '操！', e: '操他妈的！' }, '', TIGER),
    ],
    bac_win: [X('拿来吧！', 'triumphant', { d: '卧槽，拿来吧！', s: '他妈的，拿来！', e: 'Fuck yeah！拿来！' }, '', TIGER)],
    bac_push: [X('和局？', 'annoyed', { m: '和局？搞什么。', d: '和局？扯淡！', s: '他妈的，和局？' }, '', TIGER)],
  },

  // 🐱 猫：冷、毒、不屑
  smug: {
    react_taunt: [X('真可爱。', 'sarcastic', { d: '呵，真可爱，妈的。', s: '真他妈可爱。', e: '哦，去你的。' }, 't'), X('你开心就好。', 'sarcastic', { s: '你他妈开心就好。' }, 't')],
    lose: [
      X('……真的假的。', 'annoyed', { m: '……真的假的？见鬼。', d: '……真的假的？妈的。', s: '……真他妈的。' }),
      X('哼，丢人。', 'frustrated', { m: '哼，真丢人。', d: '妈的，丢人。', s: '这他妈也太丢人了。' }),
      X('……这都能输？', 'shocked', { m: '……这都能输？见鬼了。', d: '……卧槽，这都能输？', s: '……我操，这都能输？' }, 's'),
    ],
    fold: [X('这牌，配不上我。', 'annoyed', { d: '这破牌，配不上我。', s: '这他妈什么破牌。' }, 'w')],
    react_allin: [X('哦？你认真的？', 'sarcastic', { d: '卧槽，你认真的？', s: '你他妈认真的？' }, 't')],
    react_raise: [X('你真觉得自己很厉害？', 'sarcastic', { d: '你还真觉得自己很厉害？呵。', s: '你他妈真觉得自己很厉害？' }, 't')],
    win: [X('可怜。', 'sarcastic', { m: '真可怜。', d: '可怜。呵。', s: '可怜。真他妈尴尬。' }, 't')],
    win_big: [X('哼，理所当然。', 'triumphant', { d: '哼，妈的，理所当然。', s: '他妈的，理所当然。' })],
    bluff_win: [X('呵，真好骗。', 'sarcastic', { d: '呵，妈的，真好骗。', s: '呵，真他妈好骗。' }, 't')],
    bj_bust: [X('……啧。', 'annoyed', { m: '……啧，见鬼。', d: '……啧，妈的。', s: '……操。' })],
    bj_blackjack: [X('哼，当然。', 'triumphant', { d: '哼，卧槽，当然。', s: '他妈的，当然是我。' })],
    bjd_player_bj: [X('……哼，运气。', 'annoyed', { m: '……哼，见鬼的运气。', d: '……妈的，运气。' })],
    bac_lose: [X('……无聊。', 'annoyed', { m: '……真无聊。', d: '……妈的。', s: '……操。真他妈无聊。' })],
    bac_push: [X('……和？认真的？', 'sarcastic', { d: '……和？扯淡吧。', s: '……他妈的，和？' })],
  },

  // 🦊 狐狸 / 🦝 浣熊：轻笑着骂，心理战
  mysterious: {
    react_taunt: [X('哦，走开啦～', 'amused', { m: '哦，见鬼去吧～', d: '哦，滚啦～', s: '哦，滚吧你～', e: 'Oh, fuck off～' }, 't', FOX), X('嘘……别得意太早。', 'amused', { d: '嘘……妈的，别得意太早。' }, 't', RACCOON)],
    lose: [
      X('……呵。行吧。', 'frustrated', { m: '……呵。见鬼。', d: '……呵，妈的。', s: '……呵。操。' }),
      X('……这不在剧本里。', 'shocked', { m: '……见鬼，这不在剧本里。', d: '……卧槽，这不在剧本里。', s: '……他妈的，这不在剧本里。' }, 's'),
    ],
    fold: [X('……这牌嘛，留给你。', 'sarcastic', { d: '……这破牌，留给你。', s: '……这他妈的牌，留给你吧。' }, 'w')],
    react_allin: [X('哦？你真以为我会上当？', 'sarcastic', { d: '哦？你真以为老子会上当？', s: '你他妈真以为我会上当？' }, 't', FOX)],
    react_raise: [X('……走开啦～', 'amused', { d: '……滚啦～', s: '……滚吧你～', e: '……Oh, fuck off～' }, 't', FOX)],
    win: [X('想得美～', 'amused', { d: '想得美，呵。', s: '想得他妈美～' }, 't', FOX), X('嘘……别声张。', 'amused', { d: '嘘……妈的，别声张。' }, '', RACCOON)],
    win_big: [X('呵……这样挺可爱的。', 'amused', { d: '呵……妈的，真可爱。', s: '呵……这他妈挺可爱的。', e: '……That was fucking cute。' }, 't', FOX)],
    bluff_win: [X('你真以为我有牌？', 'amused', { d: '你还真以为我有牌？呵。', s: '你他妈真以为我有牌？' }, 't')],
    bj_bust: [X('……哎呀。', 'frustrated', { m: '……哎呀，见鬼。', d: '……哎呀，妈的。', s: '……Well, shit。' })],
    bj_blackjack: [X('……呵，天生的。', 'amused', { d: '……卧槽，天生的。', s: '……他妈的，天生的。' })],
    bjd_player_bj: [X('……哎呀，被你抓住了。', 'surprised', { d: '……卧槽，被你抓住了。' })],
    bac_lose: [X('……呵，月亮躲起来了。', 'frustrated', { m: '……见鬼。', d: '……妈的。', s: '……操。' })],
    bac_push: [X('……和？有意思。', 'amused', { d: '……和？扯淡。', s: '……他妈的，和？' })],
  },

  // 🐶 狗：真诚热情，最多“该死”
  friendly: {
    react_taunt: [X('哈哈，下一把看我的！', 'happy', { m: '该死，下一把看我的！' }, 't')],
    lose: [X('哎呀！输了！', 'disappointed', { m: '该死！输了！' }), X('这都能输？！', 'shocked', { m: '见鬼，这都能输？！' }, 's')],
    bj_bust: [X('哎呀，爆了！', 'disappointed', { m: '该死，爆了！' })],
    bac_lose: [X('哎呀！', 'disappointed', { m: '该死！' })],
    win_big: [X('哇！太好了！', 'excited', { m: '哇！该死的太好了！' })],
  },

  // 🐰 兔子：慌了就脱口而出
  nervous: {
    react_taunt: [X('别、别得意！', 'nervous', { m: '别、别得意！见鬼！', d: '别、别得意！卧槽！' }, 't')],
    lose: [
      X('不、不、不……', 'afraid', { m: '不、不、不……见鬼！', d: '不、不、不——卧槽！', s: '不、不、不——操！' }),
      X('什么？！', 'shocked', { m: '什、什么鬼？！', d: '卧、卧槽？！', s: '什么——我操？！', e: 'WHAT THE FUCK？！' }, 's'),
    ],
    react_allin: [X('啊？！全、全押？！', 'afraid', { m: '见、见鬼！全押？！', d: '卧槽！全、全押？！', s: '我操！全、全押？！' })],
    fold: [X('不、不行不行……', 'nervous', { m: '什、什么鬼牌……', d: '这、这什么破牌……' }, 'w')],
    win_big: [X('天、天哪！', 'shocked', { m: '天、天哪！见鬼了！', d: '卧、卧槽！！', s: '我操！！真的假的！', e: 'Holy shit！我操！！' })],
    bj_bust: [X('啊！爆、爆了！', 'afraid', { m: '啊！见鬼！爆了！', d: '卧槽！爆了！', s: '操！爆了！' })],
    bj_blackjack: [X('二、二十一！', 'shocked', { d: '卧、卧槽！二十一！', s: '我操！二十一！', e: 'Holy shit！二十一！' })],
    bj_lose: [X('呜……', 'disappointed', { m: '呜……见鬼。', d: '呜……妈的。' })],
    bac_lose: [X('啊……', 'afraid', { m: '啊……见鬼。', d: '啊……卧槽。', s: '啊……操。' })],
    bac_win: [X('真、真的？！', 'shocked', { d: '卧槽，真的？！', s: '我操，真的？！' })],
  },

  // 🐻 熊 / 🐼 熊猫 / 🐨 考拉：平时慢悠悠；熊猫被惹烦了才爆一句（所以很有冲击力）
  heavy: {
    react_taunt: [X('……嗯。随你。', 'annoyed', { d: '……嗯。随便你，妈的。', s: '……能不能他妈的别烦我。' }, 't', PANDA), X('……唔，等着瞧。', 'annoyed', { m: '……唔，见鬼，等着瞧。' }, 't', BEAR_KOALA)],
    lose: [
      X('啊……唉。', 'defeated', { m: '啊……见鬼。', d: '啊……妈的。', s: '啊……操。' }, '', PANDA),
      X('……认真的？', 'frustrated', { m: '……认真的？搞什么。', d: '……认真的？妈的。', s: '……你他妈认真的？' }, 's', PANDA),
      X('……唔，可恶。', 'frustrated', { m: '……唔，该死。', d: '……唔，妈的。' }, '', BEAR_KOALA),
    ],
    react_allin: [X('……能不能别烦我。', 'annoyed', { m: '……搞什么。能不能别烦我。', d: '……妈的，能不能别烦我。', s: '……搞什么？他妈的能不能别烦我。' }, '', PANDA)],
    fold: [X('嗯……不要了。', 'disappointed', { m: '嗯……什么鬼牌。', d: '嗯……破牌。' }, 'w')],
    win_big: [X('……哇。', 'shocked', { d: '……卧槽。', s: '……我操。' }, '', PANDA)],
    bj_bust: [X('……啊，爆了。', 'defeated', { m: '……啊，见鬼。', d: '……啊，妈的。', s: '……Ah... shit。' }, '', PANDA)],
    bac_lose: [X('……唉。', 'defeated', { m: '……见鬼。', d: '……妈的。' })],
    bac_push: [X('……和？', 'confused', { m: '……和？搞什么。' })],
  },

  // 🐵 猴子 / 🐸 青蛙：最吵、最乱、最容易爆粗
  playful: {
    react_taunt: [X('哈？你说啥？！', 'amused', { d: '哈？卧槽你说啥？！', s: '哈？你他妈说啥？！', e: 'HAHA！去你的！' }, 't')],
    lose: [
      X('啊啊啊！什么啊！', 'furious', { m: '啊啊啊！什么鬼啊！', d: '啊啊啊！卧槽！', s: '啊啊啊！我操！', e: 'WHAT THE FUCK？！操！' }, '', MONKEY),
      X('不可能！不可能！', 'shocked', { m: '见鬼！不可能！', d: '卧槽！不可能！', s: '他妈的！不可能！', e: '这他妈太疯了！操！' }, 's', MONKEY),
      X('呱？！呱呱？！', 'shocked', { m: '呱？！见鬼！', d: '呱？！卧槽！', s: '呱！我操！', e: '呱！操他妈的！' }, '', FROG),
      X('管它的！', 'frustrated', { m: '管它的！见鬼！', d: '去它的！', s: '去他妈的！', e: 'Fuck it！去他妈的！' }),
    ],
    react_allin: [X('哈哈！来真的？！', 'excited', { d: '哈哈！卧槽！来真的？！', s: '哈哈！我操！来真的？！', e: 'HAHA！SHIT！来真的？！' })],
    react_raise: [X('哈！你敢？', 'amused', { d: '哈！卧槽你敢？', s: '哈！你他妈敢？' }, 't')],
    fold: [X('这什么牌啊！', 'annoyed', { m: '这什么鬼牌啊！', d: '卧槽，这什么牌！', s: '这他妈什么牌啊！' }, 'w')],
    win_big: [
      X('冲冲冲！！', 'triumphant', { d: '卧槽！冲冲冲！！', s: '我操！！冲冲冲！！', e: "LET'S FUCKING GOOOO！！" }, '', MONKEY),
      X('呱哈哈哈！', 'triumphant', { d: '呱！卧槽！哈哈哈！', s: '呱！我操！哈哈哈！' }, '', FROG),
    ],
    win: [X('嘿嘿，太简单了！', 'amused', { d: '嘿嘿，卧槽，太简单了！', s: '嘿嘿，太他妈简单了！' }, 't')],
    bluff_win: [X('哈哈！我啥都没有！', 'amused', { d: '哈哈！老子啥都没有！', s: '哈哈！老子他妈的啥都没有！' }, 't')],
    bj_bust: [X('啊！爆了！哈哈！', 'shocked', { m: '见鬼！爆了！哈哈！', d: '卧槽！爆了！哈哈！', s: '操！爆了！哈哈！', e: 'HAHA！SHIT！爆了！' })],
    bj_blackjack: [X('二十一！耶！', 'triumphant', { d: '卧槽！二十一！', s: '我操！！二十一！', e: "二十一！LET'S FUCKING GO！" })],
    bj_lose: [X('啊！又输！', 'annoyed', { m: '见鬼！又输！', d: '卧槽，又输！', s: '操！又输！' })],
    bac_lose: [X('啊啊啊！', 'furious', { m: '啊啊啊！见鬼！', d: '啊啊啊！卧槽！', s: '啊啊啊！操！', e: '操他妈的！啊啊啊！' })],
    bac_win: [X('哈哈！赢了！', 'triumphant', { d: '卧槽！赢了！', s: '我操！赢了！哈哈！', e: 'FUCK YES！赢了！' })],
    bac_push: [X('和？！哈？！', 'shocked', { m: '和？！什么鬼？！', d: '和？！卧槽？！', s: '和他妈的局？！' })],
    bac_tie_win: [X('和局！押中了！', 'shocked', { d: '卧槽！和局！', s: '我操！和局押中了！', e: 'HOLY SHIT！和局！' })],
  },
};

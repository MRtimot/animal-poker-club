// 老虎机（Phase 7.2.3.3）：大厅、机器介绍、主持、操作区、中奖演出、补给、离开确认。
// 成对写法：['简体中文（逐字来自原界面 / 原数据）', 'English']。机器的英文名（MACHINES[id].en）原来就有，直接使用。
import type { PairTree } from '../pairs';

export const slotPairs = {
  // 大厅（模式卡）
  tagline: ['五台机器，五种手感；同一个公平的引擎。', 'Five machines, five different feels, one fair engine.'],
  record: ['你已经转了 {spins} 次 · 中奖率 {rate} · 最大单转 +{big}', 'You’ve spun {spins} times · Hit rate {rate} · Biggest win +{big}'],
  // 老虎机大厅
  syncFailed: ['服务器暂时无法同步你的资料。这次是练习机，不影响账号筹码。', 'The server can’t sync your profile right now. This is a practice machine and won’t affect your account chips.'],
  backToModes: ['返回游戏模式选择', 'Back to game modes'],
  modes: ['← 游戏模式', '← Game Modes'],
  hubSub: ['老虎机 · 5 台机器', 'Slot Machines · 5 machines'],
  coins: ['虚拟金币', 'Virtual coins'],
  coinsN: ['虚拟金币 {n}', 'Virtual coins {n}'],
  pickMachine: ['选择一台机器', 'Choose a machine'],
  host: ['主持', 'Host'],
  play: ['玩法', 'Layout'],
  ways: ['5 × 3 · 243 路', '5 × 3 · 243 ways'],
  lines: ['{reels} × {rows} · {n} 线', '{reels} × {rows} · {n} lines'],
  volatility: ['波动性 {v}', 'Volatility: {v}'],
  bet: ['下注', 'Bet'],
  rtp: ['理论返还 {n}%', 'Theoretical return {n}%'],
  yourRecord: ['你的记录', 'Your record'],
  spinsN: ['{n} 转', { one: '{n} spin', other: '{n} spins' }],
  biggest: ['最大单转 +{n}', 'Biggest win +{n}'],
  paytable: ['赔付表', 'Paytable'],
  seating: ['正在入座…', 'Taking a seat…'],
  start: ['开始 · {name}', 'Play · {name}'],
  serverNote: ['由服务器裁决，输赢计入账号的虚拟筹码。', 'Results are decided by the server and count toward your account’s virtual chips.'],
  guestNote: ['游客：在你的设备上运行，使用本机的虚拟金币。', 'Guest: runs on your device with this device’s virtual coins.'],
  noCashNote: [' 只有虚拟金币，不能兑换、不能提现。', ' Virtual coins only. They can’t be exchanged or cashed out.'],
  /** 波动性（与 VOLATILITY_NAME 逐字相同） */
  vol: {
    low: ['低', 'Low'],
    medium: ['中', 'Medium'],
    high: ['高', 'High'],
    'very-high': ['极高', 'Very high'],
  },
  /** 中奖等级（与 WIN_TIER_NAME 的中文逐字相同） */
  tier: {
    none: ['未中奖', 'No win'],
    win: ['中奖', 'Win'],
    big: ['大奖', 'Big win'],
    mega: ['巨奖', 'Mega win'],
    epic: ['史诗大奖', 'Epic win'],
  },
  /** 每台机器：主题（中文与 MACHINES[id].theme 相同）、介绍、圣诞副标题、主持的性格（与 SLOT_HOSTS 相同） */
  machine: {
    'royal-lion': {
      theme: ['Luxury Fortune · 奢华王者', 'Luxury Fortune'],
      blurb: [
        '黑金与深红的皇家宝库。厚重的机械三轮，一拉杆一声闷响；狮王印是百搭，每参与一个奖金翻倍。',
        'A royal vault in black gold and deep crimson. Three heavy mechanical reels land with a satisfying thud. The Lion Seal is wild and doubles the prize for each one in a win.',
      ],
      xmas: ['皇家圣诞 · 壁炉、金色挂球与窗外的雪', 'Royal Christmas · A fireplace, golden ornaments and snow outside'],
      hostTrait: ['威严 · 沉稳 · 王者气度', 'Commanding · Steady · Regal'],
    },
    'fox-fortune': {
      theme: ['Midnight Trickster · 午夜诡狐', 'Midnight Trickster'],
      blurb: [
        '午夜蓝与暗紫，月光下的狐火。转轮像被魔法推动；满月是分散符号，出现在任何位置都算。',
        'Midnight blue and deep violet, with foxfire under the moon. The reels spin as if by magic. The Full Moon is a scatter and counts anywhere it lands.',
      ],
      xmas: ['狐狸的冬日好运 · 月光、雪痕与蓝色的闪光', 'The Fox’s Winter Luck · Moonlight, snow trails and blue sparkles'],
      hostTrait: ['聪明 · 爱捉弄人 · 神秘', 'Clever · Loves a prank · Mysterious'],
    },
    'panda-bamboo': {
      theme: ['Premium Bamboo Dreams · 竹林好梦', 'Premium Bamboo Dreams'],
      blurb: [
        '翡翠、深色竹林与柔和的金光。20 条线、经常有小奖，节奏不急不慢；玉莲是分散符号。',
        'Jade, a dark bamboo grove and soft golden light. 20 lines with frequent small wins at an unhurried pace. The Jade Lotus is a scatter.',
      ],
      xmas: ['熊猫的圣诞梦 · 积雪的竹林、灯笼与暖光', 'The Panda’s Christmas Dream · Snowy bamboo, lanterns and warm light'],
      hostTrait: ['慢悠悠 · 可爱 · 心平气和', 'Unhurried · Adorable · Calm'],
    },
    'tiger-rush': {
      theme: ['Wild Energy · 狂野力量', 'Wild Energy'],
      blurb: [
        '暗色金属、红光与金边。243 路，转得最快、停得最狠；虎魂是百搭（只在中间三列出现）。',
        'Dark metal, red light and gold trim. 243 ways, the fastest spins and the hardest stops. The Tiger Spirit is wild (middle three reels only).',
      ],
      xmas: ['猛虎圣诞冲刺 · 红光、冲击与炸开的雪', 'The Tiger’s Christmas Rush · Red light, impact and bursting snow'],
      hostTrait: ['霸气 · 急性子 · 充满力量', 'Bold · Impatient · Full of power'],
    },
    'dark-moon': {
      theme: ['Shadow Fortune · 暗影命运', 'Shadow Fortune'],
      blurb: [
        '黑色、暗红与暗银，烟雾与月光。越转越暗、心跳越来越清楚；极高波动，血月是分散符号，狼眼百搭 ×3。',
        'Black, deep red and dark silver, with smoke and moonlight. The longer you spin, the darker it gets and the louder your heartbeat. Very high volatility: the Blood Moon is a scatter and the Wolf Eye is a ×3 wild.',
      ],
      xmas: ['黑暗圣诞 · 月光下的雪、深红的灯与银色的装饰', 'Dark Christmas · Moonlit snow, crimson lights and silver decorations'],
      hostTrait: ['冷静 · 话少 · 目光锐利', 'Calm · Quiet · Sharp-eyed'],
    },
  },
  // 牌桌（机器前）
  leaveLabel: ['离开机器，回到老虎机大厅', 'Leave the machine and go back to the slot lobby'],
  leaveTitle: ['回到老虎机大厅', 'Back to the slot lobby'],
  infoLabel: ['赔付表与规则', 'Paytable & rules'],
  infoTitle: ['赔付表与规则（I）', 'Paytable & rules (I)'],
  round: ['局', 'Spin'],
  winLabel: ['{tier}：赢得 {n} 虚拟金币', '{tier}: you win {n} virtual coins'],
  winSub: ['虚拟金币 · {x}', 'Virtual coins · {x}'],
  skipHint: ['点击或按空格跳过', 'Tap or press Space to skip'],
  refillTitle: ['虚拟金币不够最低下注（{n}）', 'Not enough virtual coins for the minimum bet ({n})'],
  otherMachine: ['换一台机器', 'Choose Another Machine'],
  tooBig: ['虚拟金币不够这一注，已经换成买得起的下注', 'Not enough virtual coins for that bet, so it was lowered to one you can afford'],
  stopping: ['停止中…', 'Stopping…'],
  stop: ['停', 'Stop'],
  skip: ['跳过', 'Skip'],
  spin: ['转动', 'Spin'],
  balance: ['余额 {n} 虚拟金币', 'Balance {n} virtual coins'],
  inPlay: ['下注中', 'In play'],
  lastSpin: ['上一转', 'Last spin'],
  betGroup: ['下注（虚拟金币）', 'Bet (virtual coins)'],
  betLess: ['减少下注', 'Decrease bet'],
  betMore: ['增加下注', 'Increase bet'],
  stopLabel: ['快速停止（结果已经确定，只是更快停下）', 'Quick stop (the result is already decided; the reels just stop sooner)'],
  skipLabel: ['跳过中奖演出', 'Skip the win animation'],
  spinLabel: ['转动，下注 {n} 虚拟金币', 'Spin, betting {n} virtual coins'],
  processing: ['处理中…', 'Processing…'],
  leaveConfirm: ['确定要离开{name}吗？', 'Leave {name}?'],
  stay: ['继续', 'Stay'],
  backHome: ['返回首页', 'Back to Home'],
  backToSlots: ['回到老虎机大厅', 'Back to the Slot Lobby'],
  leaveMid: ['这一转已经开始：结果在转动开始时就确定了，你的 {n} 下注会照常按结果结算。', 'This spin has started. The result was decided when it began, and your {n} bet will be settled as usual.'],
  leaveSaved: ['你的虚拟金币、经验和统计都已经保存。', 'Your virtual coins, XP and stats are already saved.'],
} as const satisfies PairTree;

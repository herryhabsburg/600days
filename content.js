/* 像素纪念小岛 · 所有可改文案集中在这里 */
window.ISLAND_CONTENT = {
  startDate: "2025-04-09",
  names: { host: "胡宇航", partner: "张思雅" },

  title: "600 天",
  subtitle: "像素纪念岛",
  intro: "从 2025 年 4 月 9 日开始，到今天。",
  heroNote: "你是我计划里唯一没变过的事。",

  // 上岛角色：性别、名字、形象（颜色都在这里，改这里就能换衣服）
  character: {
    title: "先做一个你",
    intro: "选个性别，起个名字，再挑个样子，就可以上岛了。",
    editTitle: "改改你的样子",
    editIntro: "名字和形象都能换，岛还是那座岛。",
    namePlaceholder: "写上你的名字",
    genders: { boy: "男孩", girl: "女孩" },
    start: "上岛",
    save: "保存",
    looks: {
      boy: [
        { id: "boy-blue", name: "蓝衫", hair: "#4B3A3A", skin: "#F2C9A8", cloth: "#7A94AC", clothDark: "#5F7B95", pants: "#6B6B7A", boots: "#3A2C2C" },
        { id: "boy-green", name: "绿衣", hair: "#3A2C2C", skin: "#F2C9A8", cloth: "#8FAE7E", clothDark: "#6E8F5E", pants: "#5E5560", boots: "#3A2C2C" },
        { id: "boy-yellow", name: "黄帽", hair: "#4B3A3A", skin: "#EEC39F", cloth: "#E8CE8F", clothDark: "#C9A968", pants: "#6B6B7A", boots: "#4B3A3A" },
        { id: "boy-white", name: "白T", hair: "#2F2A2A", skin: "#F6D3B3", cloth: "#F2EDE4", clothDark: "#D8CFC0", pants: "#7A94AC", boots: "#4B3A3A" },
        { id: "boy-black", name: "黑衫", hair: "#2B2530", skin: "#EEC39F", cloth: "#4A4652", clothDark: "#35313D", pants: "#5E5560", boots: "#211D21" },
        { id: "boy-red", name: "红夹克", hair: "#6B4B3E", skin: "#F2C9A8", cloth: "#C96B63", clothDark: "#A4524B", pants: "#5E5560", boots: "#3A2C2C" }
      ],
      girl: [
        { id: "girl-pink", name: "粉裙", hair: "#6B4B3E", skin: "#F6D3B3", cloth: "#E8C6C9", clothDark: "#C98D94", pants: "#6B6B7A", boots: "#A96F75" },
        { id: "girl-white", name: "白裙", hair: "#4B3A3A", skin: "#F2C9A8", cloth: "#F6EFE6", clothDark: "#E3D6C4", pants: "#B7A99A", boots: "#6B4B3E" },
        { id: "girl-blue", name: "蓝裙", hair: "#3A2C2C", skin: "#F6D3B3", cloth: "#A8C3D8", clothDark: "#7FA0BC", pants: "#6B6B7A", boots: "#5F7B95" },
        { id: "girl-yellow", name: "黄裙", hair: "#7A5636", skin: "#EEC39F", cloth: "#EFDCA8", clothDark: "#D4BC7E", pants: "#8A6B55", boots: "#A96F75" },
        { id: "girl-purple", name: "紫裙", hair: "#4B3A4A", skin: "#F2C9A8", cloth: "#BDA8D8", clothDark: "#9A82BC", pants: "#6B6B7A", boots: "#7A5F95" },
        { id: "girl-mint", name: "薄荷", hair: "#3A4B3A", skin: "#F6D3B3", cloth: "#B7DCC8", clothDark: "#8EB8A4", pants: "#7A9A8A", boots: "#4B6B5F" }
      ]
    }
  },

  // 岛上的三只小狗（性格影响它们怎么走、怎么跟人，以及互动时的反应）
  pets: [
    {
      id: "doudou", kind: "schnauzer", name: "豆豆", title: "雪纳瑞",
      personality: "活泼、粘人", desc: "一叫就来，走到哪跟到哪，最喜欢扑到人身上蹭手。",
      speed: 26, followChance: 0.85, wanderRadius: 5, idleBase: 1.1,
      line: "豆豆把下巴搁在你鞋上，不走了。"
    },
    {
      id: "meimei", kind: "corgi", name: "妹妹", title: "柯基串",
      personality: "年纪大、很乖", desc: "花花的妈妈。不爱动，叫她会慢慢看你一眼，然后坐下。",
      speed: 11, followChance: 0.15, wanderRadius: 2, idleBase: 4.5,
      line: "妹妹慢慢走过来，坐下了。"
    },
    {
      id: "huahua", kind: "tusong", name: "花花", title: "土松串",
      personality: "年纪最小、魔丸", desc: "不听话，到处乱跑，偶尔叼走东西，互动也全看它心情。",
      speed: 22, followChance: 0.25, wanderRadius: 8, idleBase: 1.8,
      line: "花花绕着你跑了两圈，又跑开了。"
    }
  ],

  // 连续点左上角「600天」5 次浮出来的话
  egg: "其实第一次见你那天，我就想过以后。只是那时候没敢说。",

  // 悄悄话灯塔里的信（一行一句）
  letter: [
    "喜欢你笑的时候，眼睛先弯。",
    "喜欢你讲那些其实不重要的小事。",
    "喜欢你在我旁边，什么都不做也行。",
    "喜欢这件事，我还没打算停。",
    "第 600 天快乐，老婆大人",
    "我们要永远永远在一起！",
    "我们是天下第一好！"
  ],

  // 岛上地点：name 是门牌，sub 是副标题，hint 是靠近时的提示
  locations: {
    sign:     { name: "岛上木牌", sub: "第 600 天", hint: "看看这座岛的记日" },
    lighthouse:{ name: "悄悄话灯塔", sub: "想对你说", hint: "灯亮着，有人留了话" },
    studio:   { name: "回忆照相馆", sub: "被拍下来的日子", hint: "胶卷还挂在墙边" },
    cinema:   { name: "海边电影院", sub: "会动的那些瞬间", hint: "今天放你们的片子" },
    house:    { name: "双人小屋", sub: "我们的日常", hint: "窗台的花还开着" },
    garden:   { name: "心愿花园", sub: "想一起做的事", hint: "树上挂着没点亮的星" },
    blessing: { name: "祝福墙", sub: "给岛上的人留一句话", hint: "墙上贴满了写给大家的话" },
    shop:     { name: "岛上商店", sub: "把海里的东西换成贝壳币", hint: "货架上摆着鱼干和花束" },
    sleep:    { name: "梦乡小屋", sub: "把今天睡过去", hint: "屋里有张晒过太阳的床" },
    dock:     { name: "时光码头", sub: "我们的故事", hint: "船票按日子排好了" }
  },

  // 心愿花园的初始条目（没有服务器时显示）
  planSeed: [
    "一起去看一次海",
    "一起看一次日出",
    "一起学会做一道菜",
    "一起去一座没去过的城市",
    "一起坐一次很久的火车",
    "一起拍一组正式的照片",
    "一起养一盆植物，看着它长大",
    "一起在冬天吃一次火锅",
    "一起做一本只属于我们的相册",
    "一起过完下一个 600 天"
  ],

  // 故事页初始船票（没有服务器时显示；线上会从 /api/stories 读）
  storySeed: [
    { date: "2025-04-09", title: "在一起", text: "从这天起，日历上的数字开始有了别的意义。" },
    { date: "2025-05-20", title: "第一个 520", text: "第一次把喜欢说得很小声，还是被你听见了。" },
    { date: "2025-08-16", title: "第一次旅行", text: "去了一个不算远的地方，回来的时候觉得心里满了一点。" },
    { date: "2025-12-31", title: "一起跨年", text: "倒数结束，身边还是你。" },
    { date: "2026-04-09", title: "一周年", text: "一年很快，快到我还没来得及习惯。" },
    { date: "2026-11-30", title: "第 600 天", text: "今天之后，还有下一个 600 天。" }
  ],

  // 照片馆 / 电影院入场
  mediaGate: {
    price: 52,
    text: "用管理密码直接进，或者花 52 枚贝壳币进去观看一次。每个上岛的人都要自己选一次。",
    codeBtn: "用管理密码进",
    coinsBtn: "花 52 贝壳币观看一次",
    cancel: "先不进去"
  },

  // 新上岛时自动弹出的公共公告
  blessingNotice: {
    title: "岛上公告",
    subtitle: "新上岛的人，先去祝福墙",
    text: "西边有一面祝福墙。每个上岛的人先在那里写一句祝福，写完可以领 10 枚贝壳币。",
    ok: "这就去",
    later: "稍后再去"
  },

  // 集齐三个沙滩贝壳后浮出来的话
  shellSecret: "三颗贝壳捡齐了。以后也一起，走很多很多次海边。",

  help: [
    "第一次上岛先做一个自己：选性别、填名字、挑形象",
    "角色可以上传照片生成像素皮肤；照片只在本机处理，不上传服务器",
    "点自己可以选个人动作：转圈、后空翻、跳舞、比耶等，还会弹出一张动作照片",
    "点地面走路；在岛上只能走陆地",
    "出海要走到码头那条船旁边，选「出海」；想上岛要开回那里选「上岛」",
    "点房子 / 按 E：进屋；右上角「角色」可以换人走",
    "对方上岛后，你能看见 TA 的角色和头顶名字",
    "点对方的角色：招手 / 比心 / 送花 / 抱抱；互动时两个人都要站定做完",
    "岛上木牌里有「上岛成员」，能看到大家是在岛上、出海还是已下线",
    "右上角「地图」：找不到地方就打开看看",
    "点湖面可以选湖边钓鱼或喂鱼；沙滩上还藏着三个贝壳",
    "点小狗可以看好感度、摸摸、喂食、逗它玩（喂食会消耗鱼/螃蟹/海带）",
    "出海后右下角可以钓鱼或捕猎，钓到的东西在右上角「角色」的储物袋里",
    "新上岛会先看到公告：去祝福墙写祝福，第一次写完能领 10 枚贝壳币",
    "点对方角色打开大档案：加好友、送钱、送礼物、招手互动；角色按钮有红点提醒",
    "大档案里可以直接私信好友；送礼物能挑背包里的东西，送钱可以自己填数量",
    "钓鱼、捕猎会转一个转盘，可能空手而归；收获可以拿去岛上商店卖钱",
    "岛上草地上会闪光，能捡到贝壳币；湖里也能钓鱼，鱼种和海里的不一样",
    "右下角有「回码头」按钮，随时一键回码头；岛上天气会随机变化，影响走路速度、钓鱼和小狗好感",
    "照相馆和电影院进门要选：用管理密码，或花 52 枚贝壳币看一次；每个角色单独扣；添加/修改照片视频和首页照片每次都要管理密码",
    "右下角有「天气」按钮，输入管理密码才能手动切换岛上天气",
    "岛东边有一间梦乡小屋，进去可以睡觉；所有在线的人都睡着时，会一起跳过当前天气",
    "晴天走得快，炎热走得慢；暴雨不能出海钓鱼；下雪海面结冰，可以不坐船直接走上去",
    "商店里能买吃的和花束；喂狗和逗狗有冷却，别一直戳它",
    "左下角「世界」可以和大家说话；按住 Ctrl 点地面能瞬移（海上不行）",
    "右上角按钮：切换白天和夜晚"
  ]
};

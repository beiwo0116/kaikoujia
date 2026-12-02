export const CATEGORIES = [
  { id: "tutor", label: "家教" },
  { id: "design", label: "设计" },
  { id: "dev", label: "开发" },
  { id: "photo", label: "摄影" },
  { id: "other", label: "其他" },
] as const;

export type CategoryId = (typeof CATEGORIES)[number]["id"];

export function isCategory(value: string): value is CategoryId {
  return CATEGORIES.some((item) => item.id === value);
}

export function categoryLabel(id: CategoryId): string {
  return CATEGORIES.find((item) => item.id === id)?.label ?? "其他";
}

export const EXAMPLE_SETS: Record<CategoryId, readonly string[]> = {
  tutor: [
    "初二数学，每周两次，每次 90 分钟，上门。心里价 200，不敢说。",
    "高三英语口语，每周一次，线上 60 分钟。心里价 150，不知道含不含作文批改。",
    "小学钢琴入门，周末上门 45 分钟。心里价 180，乐理要不要另算没想好。",
    "雅思写作批改，每篇作文。心里价 80，要不要含一次讲解。",
  ],
  design: [
    "一张校园招新海报，要主视觉和两张延展。心里价 800，怕报高了没人要。",
    "一套小红书封面，6 张同一风格。心里价 600，想留源文件。",
    "名片加易拉宝，品牌刚起步。心里价 1200。",
    "咖啡店的 Logo 和一页菜单。心里价 2000，不确定商用授权怎么算。",
  ],
  dev: [
    "给咖啡店做一个点单小页面，能看菜单和下单。心里价 5000，不知道该不该含后台。",
    "个人作品集网站，五个项目页。心里价 3000，要不要含域名和上线。",
    "社团活动报名页，能统计人数和导出名单。心里价 1500。",
    "美甲店预约页，选时间和美甲师。心里价 4000，支付要不要现在做。",
  ],
  photo: [
    "毕业照一组，4 个人，校园半天，精修 15 张。心里价 699，朋友价不知道怎么开口。",
    "证件照加三张形象照。心里价 199，精修张数没说。",
    "咖啡馆探店，两小时，精修 20 张发小红书。心里价 900。",
    "一家三口室内写真，半天。心里价 1599，原片归谁没谈。",
  ],
  other: [
    "帮邻居把一场周末市集的摊位流程和收款备注理清楚。心里价 600。",
    "把一场分享会的流程和主持稿理顺。心里价 400，不含当天到场。",
    "给朋友的摊位写三版朋友圈文案。心里价 300。",
    "整理一份搬家清单和费用备注。心里价 200，怕显得小题大做。",
  ],
};

export const EXAMPLES: Record<CategoryId, string> = {
  tutor: EXAMPLE_SETS.tutor[0],
  design: EXAMPLE_SETS.design[0],
  dev: EXAMPLE_SETS.dev[0],
  photo: EXAMPLE_SETS.photo[0],
  other: EXAMPLE_SETS.other[0],
};

export const TUTOR_EXAMPLE = EXAMPLES.tutor;

export function isStockExample(brief: string): boolean {
  const text = brief.trim();
  return Object.values(EXAMPLE_SETS).some((set) => set.includes(text));
}

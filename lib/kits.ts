import { EXAMPLES, type CategoryId } from "./categories";

export type QuoteKit = {
  kind: string;
  title: string;
  use: string;
  body: string;
};

function doc(kind: string, title: string, use: string, body: string): QuoteKit {
  return { kind, title, use, body: body.trim() };
}

const NUM: Record<string, number> = {
  一: 1,
  二: 2,
  两: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9,
  十: 10,
};

function countNear(brief: string, noun: string): number | null {
  const num = "(\\d+|[一二两三四五六七八九十])";
  const before = brief.match(new RegExp(`${num}\\s*(?:张|个|版|套)?\\s*${noun}`));
  const after = brief.match(new RegExp(`${noun}\\s*${num}\\s*(?:张|个|版)?`));
  const token = before?.[1] ?? after?.[1];
  if (!token) return null;
  if (/^\d+$/.test(token)) return Number(token);
  return NUM[token] ?? null;
}

function askText(brief: string): string {
  return brief
    .split(/心里价|不敢|怕报|不知道|不确定/)[0]
    .replace(/[。！？][\s\S]*$/, "")
    .trim();
}

function noPrint(brief: string): boolean {
  return /不要印刷|不印|只发朋友圈|只发屏幕|只发手机|不要印刷厂/.test(brief);
}

function stem(brief: string): string {
  if (/招新/.test(brief)) return "招新";
  if (/新品/.test(brief)) return "新品";
  if (/会员/.test(brief)) return "会员";
  if (/毕业/.test(brief)) return "毕业";
  if (/咖啡/.test(brief)) return "咖啡";
  if (/奶茶/.test(brief)) return "奶茶";
  const cleaned = askText(brief).replace(/^(帮|给|做|一张|一套|一份|一个)/, "");
  return cleaned.replace(/\s/g, "").slice(0, 6) || "这一单";
}

function designKind(brief: string): "xhs" | "print" | "brand" | "poster" | "custom" {
  if (/小红书|封面/.test(brief) && !/海报/.test(brief)) return "xhs";
  if (/名片|易拉宝/.test(brief)) return "print";
  if (/Logo|logo|菜单/.test(brief) && !/海报/.test(brief)) return "brand";
  if (/海报|主视觉|招新|宣传/.test(brief)) return "poster";
  return "custom";
}

function posterKits(brief: string): QuoteKit[] {
  const name = stem(brief);
  const pieces = countNear(brief, "海报") ?? countNear(brief, "主视觉") ?? 1;
  const extensions = countNear(brief, "延展") ?? (/延展/.test(brief) ? 1 : 0);
  const print = !noPrint(brief);
  const screen = /朋友圈|故事|手机|小红书|屏幕/.test(brief) || !print;
  const titles = /招新/.test(brief)
    ? ["加入我们", "这学期还缺你", "招新这一周"]
    : [`${name}开始`, `${name}这一张`, `来看${name}`];
  const missing = [
    /社团|店名|品牌|奶茶|咖啡|面向/.test(brief) ? "" : "名称（社团、店或活动叫什么）",
    /时间|周[一二三四五六日]|点|日期/.test(brief) ? "" : "时间",
    /地点|校门|教室|店里|地址/.test(brief) ? "" : "地点",
  ].filter(Boolean);
  const files = Array.from({ length: pieces }, (_, index) => {
    const nth = pieces > 1 ? `_0${index + 1}` : "";
    return `${name}_主视觉${nth}_预览.jpg`;
  });
  const extensionFiles = Array.from({ length: extensions }, (_, index) => {
    const shape = index % 2 === 0 ? "方图1080" : "故事1080x1920";
    return `${name}_延展${index + 1}_${shape}.jpg`;
  });
  const printFiles = print ? files.map((file) => file.replace("_预览.jpg", "_印刷.pdf")) : [];
  const spec = print
    ? `印刷的那一份才用这些设置：A3 竖版成品 297×420mm，出血 3mm，画板 303×426mm，安全区再内收 10mm，300dpi，CMYK，转曲。底部 15mm 不放字。`
    : `这一单不要印刷。不建 A3 画板，不交 CMYK，不留出血。成品只按屏幕尺寸导出。`;
  const size = print ? "主视觉按 A3 印刷稿做，另存一张长边 2000px 的预览 JPG。" : "主视觉直接做 1080×1080，只给屏幕。";

  return [
    doc(
      "设计模板",
      "这一单要交的文件",
      "按文件名做完，缺一件就不算交付。",
      `你的要求：${askText(brief)}

要交的文件
${files.map((file, index) => `${index + 1}. ${file}\n   ${size}画面上必须有：主标题、副标题、名称、时间、地点、二维码方框。`).join("\n")}
${extensionFiles.map((file, index) => `${files.length + index + 1}. ${file}\n   从对应的主视觉裁出来，不新做一套画面。`).join("\n")}
${printFiles.map((file) => `${file}\n   只在客户确认预览之后导出。`).join("\n")}

完成的标准
预览里读得到主标题、名称、时间、地点，并且上面每一个文件名都有。
${missing.length ? `现在还缺：${missing.join("、")}。这几项补上之前，文件里用占位，确认稿上标出来，不能送印，也不能当完成。` : "描述里的信息足够开始做。"}
源文件${/源文件/.test(brief) ? "你写了要留，放在 02源文件，尾款到了再发。" : "这一单没写，不交。要源文件是底气价。"}`,
    ),
    doc(
      "设计模板",
      "主视觉上就写这些",
      "字先按下面排进文件，再放图。",
      `主标题用其中一句，不超过 8 个字
${titles.map((title) => `- ${title}`).join("\n")}

副标题
${name}

信息区，一行一条
名称：${/社团|店|品牌/.test(brief) ? "按你的描述写" : "描述里没有。先写「名称待补」，确认时替换。"}
时间：${/时间|周|点|日期/.test(brief) ? "按你的描述写" : "描述里没有。没有这一行就不能交付。"}
地点：${/地点|校门|教室|地址/.test(brief) ? "按你的描述写" : "描述里没有。没有这一行就不能交付。"}
加入方式：扫右下角二维码。图还没到，就放 22mm 的空方框。

颜色
${/主色|绿色|红|蓝|黑|白/.test(brief) ? "用你指定的颜色，不再加一套。" : "描述里没指定。这一单用底色 #1E1A16、标题 #F6EFE4、强调色 #B8432F。强调色只给时间和地点。换色算第 1 次改稿。"}
不加第四种颜色，不做渐变。

位置
主标题放在画面上 1/3。
图放在中部，不要压住标题。
二维码在右下，离安全边 4mm。`,
    ),
    doc(
      "交付",
      extensions > 0 ? `${extensions} 张延展和导出` : "导出和改稿",
      "延展只裁主视觉，不重新设计。",
      `${
        extensions
          ? Array.from({ length: extensions }, (_, index) =>
              index % 2 === 0
                ? `延展 ${index + 1}，1080×1080。留下主标题、名称、二维码。删掉副标题和长信息。`
                : `延展 ${index + 1}，1080×1920。主标题放在上 1/3，底部 250px 留空。`,
            ).join("\n")
          : "这一单没有写延展，就不做第二张、第三张。"
      }
${screen && print ? "朋友圈用方图，不把印刷 PDF 发到聊天里。" : ""}

文件夹
01成品
${[...files, ...extensionFiles, ...printFiles].map((file) => `  ${file}`).join("\n")}
02源文件
  ${/源文件/.test(brief) ? "要交" : "这一单不放"}

${spec}

改稿
含 2 次：改字、换图、在这三种颜色里换。
不含：重做主图形、加一张新的延展、改成另一种尺寸。那些另计。`,
    ),
  ];
}

function xhsKits(brief: string): QuoteKit[] {
  const count = countNear(brief, "张") ?? countNear(brief, "封面") ?? 6;
  const keepSource = /源文件/.test(brief);
  const titles = Array.from({ length: count }, (_, index) => `0${index + 1}  ____`);
  return [
    doc(
      "设计模板",
      `${count} 张封面要交什么`,
      "6 个标题没到齐，就只做第 1 张的版，不算做完。",
      `你的要求：${askText(brief)}

文件
${Array.from({ length: count }, (_, index) => `${String(index + 1).padStart(2, "0")}. 封面_${String(index + 1).padStart(2, "0")}.jpg　1242×1660`).join("\n")}
${keepSource ? "另外交源文件 01 到 0" + count + "。你写了要留源文件。" : "源文件没写进要求，确认  " + count + " 张标题之前不交。"}

完成的标准
${count} 张标题左边缘对齐，角标在同一角，导出文件名按上面的序号。
描述里没有 ${count} 个标题。向客户要这 ${count} 个词，填进下面的表再做第 2 张起。表是空的，这一单还没完成。

标题
${titles.join("\n")}`,
    ),
    doc(
      "设计模板",
      "第 1 张的版",
      "后几张只换标题和主图，不改这个版。",
      `画板 1242×1660。
标题区距顶 160px，高 280px，字号 84，最多 8 个字。
标题下小字 32px，一行，写这张在讲什么。
角标在左上 48px。
人和产品放在标题下面，不挡字。
${count} 张用同一套字和同一套颜色。有一张例外，就改回第 1 张。`,
    ),
    doc(
      "交付",
      "导出",
      "先发 JPG，标题确认后再给源文件。",
      `01导出：封面_01.jpg 到封面_${String(count).padStart(2, "0")}.jpg
02源文件：${keepSource ? "要交，命名 01 到 " + String(count).padStart(2, "0") : "这一单先不交"}
改稿 2 次只换字和换图。第 3 次，或要求换版式，按张加。`,
    ),
  ];
}

function printKits(brief: string): QuoteKit[] {
  const card = /名片/.test(brief);
  const roll = /易拉宝/.test(brief);
  const name = stem(brief);
  return [
    doc(
      "设计模板",
      "这一单的印刷文件",
      "名片和易拉宝分开导出，不放在同一张画板上。",
      `你的要求：${askText(brief)}

${card ? `名片
成品 90×54mm，出血 3mm，画板 96×60mm。
正面只放三行：名字、身份、一个联系方式。超过三行就删，不把字号缩到 7pt 以下。
背面最多一句 12 个字，或一条地址。
文件：${name}_名片_印刷.pdf，另给 ${name}_名片_预览.jpg。` : "这一单没有名片。"}

${roll ? `易拉宝
画面 80×200cm。主标题放在离地约 150cm。底部 20cm 会被底座挡住，不放字，不放二维码。
二维码不小于 8cm，放在标题下面。
文件：${name}_易拉宝_印刷.pdf。` : "这一单没有易拉宝。"}

描述里没有品牌名、电话和地址。这三项补上才能送印。先用「名称待补」「电话待补」占位，标在预览上。`,
    ),
    doc(
      "设计模板",
      "版面上的字",
      "先写字，再决定留白。",
      `名字：待补
身份：一行
电话：待补，用数字
地址：${roll ? "易拉宝上出现一次" : "名片背面，可空"}

颜色没指定就用一个深色加一个底色。不在名片和易拉宝上各做一套。`,
    ),
    doc(
      "交付",
      "给印刷店",
      "预览 JPG 不拿去印刷。",
      `印刷文件：PDF，CMYK，转曲，带出血，文件名带「印刷」。
预览文件：JPG，文件名带「预览」。
改字、改电话算改稿。改成品尺寸算新的一件。`,
    ),
  ];
}

function brandKits(brief: string): QuoteKit[] {
  const logo = /Logo|logo|标志/.test(brief);
  const menu = /菜单/.test(brief);
  const name = stem(brief);
  return [
    doc(
      "设计模板",
      "Logo 和菜单交哪些",
      "菜名不替店编。栏先排好，名用客户的单子换。",
      `你的要求：${askText(brief)}

${logo ? `Logo 要交
${name}_logo.svg
${name}_logo_彩色.png 透明底
${name}_logo_单色.png 给杯套和纸巾
图形四周留半个图形宽的空白。最小宽度 12mm，再小就只用字。` : ""}

${menu ? `菜单要交
${name}_菜单_印刷.pdf
${name}_菜单_预览.jpg
A4 或 A5，2 到 3 栏。品名左对齐，价格右对齐。
一类一个小标题，一类不超过 8 行。
底部一行写价格含什么、不含什么。
单品名和价格：描述里没有菜单内容。客户把单子发来再填，不编菜名充数。单子没到，菜单文件还不能交付。` : ""}

商用只限这一家店，不含把模板卖给别的店。这句话写进同目录的 授权.txt。`,
    ),
    doc(
      "设计模板",
      "菜单这一页怎么排",
      "有单子之后按这个填，不再改栏。",
      `栏 1 标题：____
每行：品名　　价格
栏 2 标题：____
底部：价格含 ____，不含 ____。

Logo 放页眉，不放进每一栏。`,
    ),
    doc(
      "交付",
      "源文件和改稿",
      "换一道菜名是改稿，换栏数是新的一版。",
      `源文件${/源文件|授权/.test(brief) ? "要交，和授权.txt 放在一起。" : "没写进要求。底气价、尾款到了再发。"}
含 2 次改品名、改价格、改一句说明。
加一栏、换纸张、重画 Logo，另计。`,
    ),
  ];
}

function customDesignKits(brief: string): QuoteKit[] {
  const name = stem(brief);
  const count = countNear(brief, "张") ?? countNear(brief, "个") ?? 1;
  const print = /印刷|易拉宝|张贴/.test(brief) && !noPrint(brief);
  const screen = /朋友圈|手机|屏幕/.test(brief) || !print;
  const files = Array.from({ length: count }, (_, index) => {
    const shape = screen ? "方图1080" : "印刷";
    return `${name}_${String(index + 1).padStart(2, "0")}_${shape}.${print ? "pdf" : "jpg"}`;
  });
  return [
    doc(
      "设计模板",
      `${count} 件要交的文件`,
      "按文件名做完，缺一件就不算交付。",
      `你的要求：${askText(brief)}

要交的文件
${files.map((file, index) => `${index + 1}. ${file}\n   这一张只讲一件：主标题、一句说明、一个价格或时间。`).join("\n")}

完成的标准
${count} 个文件都在，每张都能读到主标题。描述里没有的价格、时间标成「待补」，待补还在就不能交付。
${print ? "需要印刷的那一份另存 PDF，带出血。预览用 JPG，不拿预览稿去印刷。" : "没有要求印刷。每张 1080×1080，JPG，长边不要另做 A3，不交印刷文件。"}`,
    ),
    doc(
      "设计模板",
      "每一张上的字",
      "先把字放进文件，再放图。",
      `主标题用「${name}」起头，不超过 8 个字。${count} 张只换后半句，不换字体和颜色。
说明一行，写这一张独有的内容。
${/价格|元/.test(brief) ? "价格按你的描述写在右下。" : "描述里没有价格。不要自己编一个价放上去。"}
动作只留一个：${/扫码|二维码/.test(brief) ? "二维码。" : "私信或到店。没写二维码就不放二维码。"}

颜色没指定就用底色 #1E1A16、字 #F6EFE4、一个强调色。不加第四种。`,
    ),
    doc(
      "交付",
      "文件夹和改稿",
      "件与件之间只换你点名要换的内容。",
      `01成品
${files.map((file) => `  ${file}`).join("\n")}
02源文件
  ${/源文件/.test(brief) ? "要交" : "这一单不放"}

含 2 次：改字、换图、换已有的颜色。
不含：加第 ${count + 1} 件、改成印刷、重做主图形。那些另计。`,
    ),
  ];
}

function designKits(brief: string): QuoteKit[] {
  const kind = designKind(brief);
  if (kind === "xhs") return xhsKits(brief);
  if (kind === "print") return printKits(brief);
  if (kind === "brand") return brandKits(brief);
  if (kind === "poster") return posterKits(brief);
  return customDesignKits(brief);
}

function photoKits(brief: string): QuoteKit[] {
  if (/证件/.test(brief)) {
    const portraits = countNear(brief, "张形象") ?? countNear(brief, "形象照") ?? 3;
    return [
      doc(
        "摄影技巧",
        `证件照和 ${portraits} 张形象照`,
        "同一套光，只改角度。",
        `你的要求：${askText(brief)}
证件照：浅灰或白背景，人离背景半步，正脸，头顶留一指。
形象照 ${portraits} 张：微侧、看镜头，其余再换角度。不换灯。
衣服褶皱开拍前拉平。后期不换装、不瘦脸、不换背景。`,
      ),
      doc(
        "规格",
        "按报名尺寸导出",
        "尺寸没写就先问，不猜一寸。",
        `${/一寸|二寸/.test(brief) ? "按你写的尺寸出。" : "描述里没有一寸或二寸。问清楚再导出，两个都要就两个都出。"}
电子版证件照长边 1000。形象照长边 2000。`,
      ),
      doc(
        "交付",
        "两个文件夹",
        "张数对上才交。",
        `01证件
02形象，里面 ${portraits} 张。
选定之后再换，按张加。洗印客户自己付。`,
      ),
    ];
  }
  const people = countNear(brief, "个人") ?? countNear(brief, "人");
  const goods = countNear(brief, "件") ?? countNear(brief, "商品");
  const retouch = countNear(brief, "精修") ?? countNear(brief, "张精修");
  if (!people && (goods || /静物|商品|产品/.test(brief))) {
    const items = goods ?? 1;
    const finished = retouch ?? items;
    return [
      doc(
        "摄影技巧",
        `${items} 件静物`,
        "按件数拍。",
        `你的要求：${askText(brief)}
第 1 件先定机位，后面 ${items - 1} 件照做：
1. 正面，商品占画面三分之二，顶上留白。
2. 45 度，看得到一个侧面。
3. 局部，只拍材质或标签。
${items} 件都拍完这 3 张就停。
灯从左侧来，背景用同一张桌面，不要直闪。
换下一件之前擦掉灰尘。标签朝向和第一件相同。`,
      ),
      doc(
        "精修",
        `精修 ${finished} 张`,
        "张数按你的描述。",
        `精修 ${finished} 张，从 ${items} 件里选，每件至少 1 张。
只调曝光和背景上的灰点，不把商品修成另一种颜色。
选片用编号 01 到 ${String(finished).padStart(2, "0")}，让对方回编号。
不在微信里传原片挑。原片${/原片/.test(brief) ? "按你的描述给。" : "这一单不交。"}`,
      ),
      doc(
        "交付",
        "文件夹",
        "文件数等于精修张数。",
        `文件夹 ${stem(brief)}_精修，里面 ${finished} 个 JPG，长边 3000。
文件名 ${stem(brief)}_01 起，按件号接在后面。
多出来的张、超时、原片，都不放进这个文件夹。`,
      ),
    ];
  }
  const place = /校园|毕业/.test(brief) ? "校园" : /室内|一家|写真/.test(brief) ? "室内" : /探店|咖啡/.test(brief) ? "店内" : "你写的场地";
  const hours = /半天/.test(brief) ? "半天" : /两小时/.test(brief) ? "两小时" : /小时/.test(brief) ? "按你写的时长" : "时长描述里没写，开拍前先写死";
  const finished = retouch ?? 0;
  return [
    doc(
      "摄影技巧",
      `${people ? people + " 人" : "人数没写"} · ${place} · ${hours}`,
      "张数按你的描述，不改成另一单的 15 张。",
      `你的要求：${askText(brief)}

${people ? `人：${people} 个。单人每人拍完就换，不无限加拍。` : "人数描述里没有。没写人数就不能排时间，先问再拍。"}
场地：${place}。${place === "校园" ? "人站在顺光里，树影落在脸上就换地方。阴天曝光加一档，闪光灯不对着脸。" : place === "室内" ? "脸朝窗户，灯先关。孩子烦了就停。" : place === "店内" ? "先门头和空镜，再菜，最后人。店员入镜先问。" : "光线按现场，不对着脸打闪。"}
时长：${hours}。到点收机器。`,
    ),
    doc(
      "精修",
      finished ? `精修 ${finished} 张` : "精修张数没写",
      "没有张数就先写张数，再按快门。",
      finished
        ? `精修 ${finished} 张，只做曝光、肤色、杂物。不换脸，不换背景。
选片用编号 01 到 ${String(finished).padStart(2, "0")}，让对方回编号。
不在微信里传原片让对方挑。原片${/原片/.test(brief) ? "按你的描述处理。" : "没写归谁，这一单不交原片。"}`
        : `描述里没有精修张数。这一单不能先拍再商量。
先写一个数字，再按这个数字选片。没写之前，不把精修算进已完成。`,
    ),
    doc(
      "交付",
      "文件夹",
      "文件数等于精修张数。",
      `${finished ? `文件夹 ${stem(brief)}_精修，里面 ${finished} 个 JPG，长边 3000，命名 ${stem(brief)}_01 起。` : "张数补上之后再建立文件夹。"}
多出来的张、超时、原片，都不在这一个文件夹里送。`,
    ),
  ];
}

function devKits(brief: string): QuoteKit[] {
  const pages: string[] = [];
  if (/菜单|点单/.test(brief)) pages.push("菜单页：分类、价格、售罄。售罄仍留在列表里。");
  if (/下单|点单/.test(brief)) pages.push("下单：数量、备注、提交后能看到这一笔的菜名和数量。");
  if (/作品集|项目/.test(brief)) pages.push(`项目页 ${countNear(brief, "个") ?? countNear(brief, "项目") ?? 5} 个：每个一张主图、三行说明。`);
  if (/报名/.test(brief)) pages.push("报名：必填只有姓名、联系方式、场次。提交后写「已收到」。");
  if (/预约|美甲/.test(brief)) pages.push("预约：先日期，再时间，再选人。已被约的时间点不了。");
  if (/导出|名单/.test(brief)) pages.push("导出：表格列是时间、姓名、联系方式、场次、备注。重复报名两行都留。");
  if (/邀请|婚礼|请柬/.test(brief)) pages.push("邀请页：时间、地点、一句说明。手机打开，不用登录。");
  if (!pages.length) pages.push(`页面按你的原话做：${askText(brief)}。描述里没有的页面不加。`);
  const backend = /不要后台|不含后台/.test(brief)
    ? "你写了不要后台，这一单没有后台。"
    : /后台/.test(brief)
      ? "你提到后台，但没有把它写成要做。标准价不含后台。要做就单独加，不在验收时塞进来。"
      : "描述里没有后台，这一单不做后台。";
  const pay = /不要支付|先不/.test(brief)
    ? "支付这一单不做。"
    : /支付/.test(brief)
      ? "你问到支付。没有写「现在就要」，这一单的页面上不放支付按钮。"
      : "描述里没有支付，页面上不放支付。";
  const title = /点单|菜单/.test(brief) ? "点单页做这些" : /邀请|婚礼|请柬/.test(brief) ? "邀请页做这些" : "按描述做的页面";
  return [
    doc(
      "页面",
      title,
      "只做你点名的页面。",
      `你的要求：${askText(brief)}

${pages.join("\n")}

页面上先出现的字，按你写的来。描述里没有的栏目不加。
${backend}
${pay}`,
    ),
    doc(
      "验收",
      "交稿前对一下",
      "对的是上面这些页面，不是另一套产品。",
      `用自己的手机对这三下。有一下不过，就不叫完成。
1. 打开页面，不连着电脑看。字不用放大也能读。
2. ${/邀请|婚礼|请柬/.test(brief) ? "看得到时间和地点，不用登录。" : /下单|点单/.test(brief) ? "提交一笔测试，看得到菜名、数量和备注。" : /报名|导出/.test(brief) ? "提交一条报名，表格里出现这一行。" : "你点名的内容都在第一屏。"}
3. 描述里没有的按钮如果出现了，算加项，不算完成。

${backend}`,
    ),
    doc(
      "范围",
      "发给对方的范围",
      "对方说顺便再加一个，就用这几句。",
      `可以复制给对方：
这一单只做：${askText(brief)}。
${backend}
${pay}
确认之后每加一个页面或字段，按个加价。
${/上线|域名/.test(brief) ? "上线和域名你提到了。没写进「要做」之前，标准价交到自己电脑上打得开。" : "部署上线没写进要做，就不包含。"}`,
    ),
  ];
}

function tutorKits(brief: string): QuoteKit[] {
  const minutes = brief.match(/(\d+)\s*分钟/)?.[1] ?? "90";
  if (/英语|雅思|口语|作文/.test(brief)) {
    const writing = /作文|写作|批改/.test(brief);
    return [
      doc(
        "课件",
        writing && !/口语/.test(brief) ? "一篇作文怎么改完" : `${minutes} 分钟口语`,
        "按你写的时长，不改成别的课。",
        `你的要求：${askText(brief)}

${
  writing && !/口语/.test(brief)
    ? `这一单是改一篇，不是上一节口语课。
顺序：先判断跑没跑题，再标 3 处语法，再标 2 处用词。每处页边只写替换的词。
不重写整篇。重写和讲解${/讲解/.test(brief) ? "你问了要不要含。没写「含」之前，这一篇不含讲解。" : "不含。"}
48 小时内交回。过时算下一篇。`
    : `0–10 分钟跟读 6 句，只纠 3 个音。
10–${Number(minutes) - 15} 分钟用学生自己写的一个话题说 4 轮：做了什么、和谁、多久、还会不会再做。
最后 15 分钟把卡壳的句子收成 5 句，当堂读出来。
布置：下次课前 1 分钟语音，只说这个话题。语音批改${/批改/.test(brief) ? "你没写含，就不含在这 " + minutes + " 分钟里。" : "不含。"}`
}`,
      ),
      doc(
        "讲义",
        "留给学生的一页",
        "空白处是学生写的，不是你没做完。",
        `话题：____（学生开课时写 4 个词）
卡壳的 5 句：
1.
2.
3.
4.
5.
下次课前交的语音，讲义上写明截止。`,
      ),
      doc(
        "边界",
        "这一节含什么",
        "家长要加内容时发这一页。",
        `时长就是你写的 ${minutes} 分钟。
${writing ? "改一篇的范围写在第一份里。" : "只练今天这一个话题。"}
加讲解、加一篇、加时长，都另计。`,
      ),
    ];
  }
  if (/钢琴|乐理|琴/.test(brief)) {
    return [
      doc(
        "课件",
        `${minutes} 分钟只弹这 8 小节`,
        "谱子不要翻过今天这 8 小节。",
        `你的要求：${askText(brief)}
前 10 分钟复习上次 4 小节。
中间只学新的 8 小节：右手、左手、合。
最后学生单独弹，你只指出断掉的小节号。
练习单写：每天 15 分钟，慢 3 遍，原速 1 遍。
${/乐理/.test(brief) ? "你问乐理算不算。没写「含」之前，这 " + minutes + " 分钟不讲乐理。" : "乐理不在这节里。"}`,
      ),
      doc(
        "练习单",
        "学生带走",
        "下课前写完拍给家长。",
        `曲名：____
停在第 ____ 小节。
错音在第 ____ 小节，下次先弹这里。
改期提前一天，当天取消算上过。`,
      ),
      doc(
        "边界",
        "不算课时的",
        "加曲、加乐理都另开。",
        `把整首曲子弹完是加时。
临时换一首新曲子，从下一节算。`,
      ),
    ];
  }
  if (/浮力/.test(brief)) {
    return [
      doc(
        "课件",
        `${minutes} 分钟 · 浮力`,
        "只上浮力，不换成数学课。",
        `你的要求：${askText(brief)}
今天只讲一件事：浸在液体里的物体受到竖直向上的浮力，大小等于它排开的液体所受的重力。g 取 10 N/kg。

0–10 分钟订正上次错的 3 道，不讲新课。
10–25 分钟板书 F浮 = G排 = ρ液 g V排。问：排开的水越重，浮力越大还是越小？
25–40 分钟两道例题。
例 1：排开 0.2 kg 的水。F浮 = 0.2 × 10 = 2 N，方向竖直向上。
例 2：物体重 5 N，漂在水面。漂浮时 F浮 = G，所以浮力是 5 N。
40–70 分钟学生写：
1. 排开 0.5 kg 的水，F浮 = ____ N
2. 上题浮力方向：____
3. 物体重 8 N 且漂浮，F浮 = ____ N
4. 物体重 8 N，沉底，F浮 ____ 8 N（大于 / 小于）
5. 同样体积，排开酒精比排开水轻，浮力更____
6. 用一句话写：漂浮时浮力和重力什么关系
70–85 分钟对答案：5；竖直向上；8；小于；小；F浮 = G。错的只重做 1 遍。
最后 4 题，下次课前交：排开 0.3 kg 水的浮力；漂浮的 6 N 木块浮力是多少；沉在水底时浮力和重力谁大；ρ 变小，F浮 怎么变。
答疑不含在这 ${minutes} 分钟里。`,
      ),
      doc(
        "讲义",
        "当堂这一页",
        "打印出来，练习区留空。",
        `今天只学：浮力。F浮 = G排。
例 1 排开 0.2 kg 水，F浮 = ____
例 2 重 5 N 且漂浮，F浮 = ____
练习 1 到 6 的空按课件排。答案不印在这一页。
页脚：微信答疑到下次课前。批改不在友好价里。`,
      ),
      doc(
        "学情",
        "月底给家长",
        "底气价才发。",
        `会了：能说出浮力竖直向上，并算出排开 0.2 kg 水时是 2 N。当堂 6 题对了 ____ 题。
还卡在：漂浮时把浮力算得比重力大。例子：重 5 N 的木块漂浮，浮力应是 5 N。
下月只抓这一件事。`,
      ),
    ];
  }
  const topic = /函数|方程|几何|英语|物理|化学|语文/.exec(brief)?.[0];
  const math = !topic || topic === "函数" || /数学/.test(brief);
  if (math && !/几何|物理|化学|语文/.test(brief)) {
    return [
      doc(
        "课件",
        `${minutes} 分钟 · 一次函数`,
        "描述没写章节时才用这一课。章节如果是几何，这些题不能拿去上。",
        `你的要求：${askText(brief)}
描述里没有章节名。这一单把新课定为一次函数。若实际要上的不是这一课，整份作废，不沿用这些题。

今天只讲 y = kx + b。k 管陡和方向，b 是和 y 轴的交点。
0–10 订正上次错的 3 道，不讲新课。
10–25 板书 y = 2x + 1，问 x 加 1 时 y 加几；再写 y = -x + 3，问升降和交点。
25–40 例 1：过 (0,1)，k=2，解析式 y=2x+1。例 2：过 (0,3) 和 (1,1)，k=-2，解析式 y=-2x+3。
40–70 六题：
1. y=3x-1，x 加 1，y 加 ____
2. 过 (0,4)，k=-1，解析式 ____
3. 过 (0,2) 和 (2,6)，k=____
4. y=-2x+5，升还是降
5. y=x/2+1 的 k 和 b
6. 过 (0,-2) 且上升，k 的符号
70–85 对答案：3；y=-x+4；2；降；k=1/2，b=1；正。错的只重做 1 遍。
最后布置 4 题，下次课前交：写出 y=-3x+2 的 k、b；过 (0,5) 且 k=2；过 (0,1) 和 (2,5) 求 k；k 为负时直线怎么走。
答疑${/答疑/.test(brief) ? "你没写进心里价。超过 20 分钟不在这 " + minutes + " 分钟里。" : "不含在这节课里。"}`,
      ),
      doc(
        "讲义",
        "当堂这一页",
        "打印出来，练习区留空。",
        `科目按你的描述。今天只学 k 和 b。
例 1、例 2 的空，和六题的空，按课件那一页排。答案不印在这一页上。
页脚写：微信答疑到下次课前。批改不在友好价里。`,
      ),
      doc(
        "学情",
        "月底给家长",
        "底气价才发。",
        `会了：能说出 k 和 b，当堂 6 题对了 ____ 题。
还卡在：两个点求 k 时分子减反。例子 (0,3) 和 (1,1)，k 应是 -2。
下月只抓这一件事。没有例子的句子不写。`,
      ),
    ];
  }
  return [
    doc(
      "课件",
      `${minutes} 分钟 · ${topic ?? "按描述"}`,
      "课按你写的主题上，不换成一次函数。",
      `你的要求：${askText(brief)}
今天只上「${topic ?? askText(brief)}」。
0–10 分钟订正上次 3 道错题。
之后只讲这一个知识点：板书不超过一页，例题 2 道从学生这章课本抄，练习 6 道、作业 4 道也从这一章出。
不另编一套别的章节的题。课本这一章没确定，讲义不印，这节课还不能交付。`,
    ),
    doc(
      "讲义",
      "抄题用的版式",
      "题从课本来，版式用这一页。",
      `今天只学：${topic ?? "____"}
例 1 原文 / 已知 / 求 / 关键一步
例 2 同上
练习 1 到 6，每题一行空
作业 4 题，写明下次课前交`,
    ),
    doc(
      "边界",
      "不含的",
      "加章节就加一节课。",
      `这 ${minutes} 分钟只含上面这一章。
答疑和批改没写进描述，就不含。`,
    ),
  ];
}

function otherKits(brief: string): QuoteKit[] {
  const text = askText(brief);
  if (/分享会|主持/.test(brief)) {
    return [
      doc("流程", "分享会时间表", "按你写的这场，不是市集。", `你的要求：${text}\n0:00 开场 5 分钟，只说今天带走的一件事。\n然后三段，每段一个例子。\n最后提问。超时的问题记下来。\n${/不含当天|不到场/.test(brief) ? "你写了不含当天到场。这一单只交时间表和主持稿。" : "人到不到现场，描述里没写。没写就不到场。"}`),
      doc("主持稿", "要念的句子", "空的名字补上才能用。", `欢迎来。今天讲 ____。讲的人是 ____。\n这一段到这里。下面一个例子。\n今天这件事是 ____。谢谢。\n名字和主题描述里没有的，补上再念。`),
      doc("边界", "交什么", "片子不在这一单改。", `交时间表和这几句。控场、递麦、改幻灯片另计。`),
    ];
  }
  if (/朋友圈|文案/.test(brief)) {
    const versions = countNear(brief, "版") ?? 3;
    return [
      doc("文案", `${versions} 版朋友圈`, "按你要的版数写，不默认再加。", `你的要求：${text}\n${Array.from({ length: versions }, (_, index) => `第 ${index + 1} 版：第一行写卖什么，中间写时间地点价格里你已经知道的，最后一行一个动作。不知道的标待补。`).join("\n")}\n待补还在，这 ${versions} 版还不能发。`),
      doc("格式", "每版都要有", "缺一行就还没写完。", `卖的是什么。\n时间、地点、价格，描述里有的才写，没有的不编。\n一个动作：私信、到店或扫码。`),
      doc("边界", "再加一版", "配图另计。", `就这 ${versions} 版。下一版、换平台、配图，另计。`),
    ];
  }
  if (/搬家/.test(brief)) {
    return [
      doc("清单", "搬家当天", "按你要的清单，人不跟着车除非你写了。", `你的要求：${text}\n前一晚单独一包：证件、药、充电器。\n一个房间一个箱子，侧面写房间名。\n易碎最后上车、最先下车。`),
      doc("费用", "三笔分开", "不合成一笔。", `车费、人工、纸箱，各写付给谁、多少、备注原文。\n服务费不垫付这些。`),
      doc("边界", "跟不跟车", "描述没写跟车，就不跟。", `交清单和三笔费用。人上车另计。`),
    ];
  }
  if (/市集|摊位/.test(brief)) {
    return [
      doc("流程", "按这场市集写的当天", "打印放桌上。", `你的要求：${text}\n开摊前 30 分钟：桌布、价签、收款码、找零。价签和收款码对一遍。\n营业时写上谁收钱、谁补货、谁答顾客。名字描述里没有，空着就不能算流程完成。\n收摊对支付宝笔数、现金和剩货。`),
      doc("收款", "备注", "每笔带摊位和日期。", `备注：市集 + 摊位名 + 日期 + 这一笔是什么。\n摊位名没写就先补。不在微信里零散收。`),
      doc("边界", "到不到场", "没写到场，人就不去。", `这一单交流程和备注。现场 4 小时另计。物料不垫付。`),
    ];
  }
  return [
    doc("流程", "按你的原话交一页", "不改成市集或搬家。", `你要完成的是：${text}\n一页里三块：步骤、谁做、钱怎么记。\n描述里没有的人名、时间和金额，标待补。待补还在，这一页还不能交付。`),
    doc("清单", "步骤就这些", "只拆你写过的动作。", `把原话按逗号拆开，每段一行，写成有先后的步骤。\n不另外加你没提的摊位、主持或搬家。`),
    doc("边界", "怎样算交完", "加一件事就另计。", `步骤、负责人、金额三项里，描述里写了的都落到纸上，才算完成。`),
  ];
}

export function kitsFor(category: CategoryId, brief: string): QuoteKit[] {
  if (category === "design") return designKits(brief);
  if (category === "photo") return photoKits(brief);
  if (category === "dev") return devKits(brief);
  if (category === "tutor") return tutorKits(brief);
  return otherKits(brief);
}

export function withKits<T extends { kits: QuoteKit[] }>(quote: T, category: CategoryId, brief: string): T {
  if (Array.isArray(quote.kits) && quote.kits.length >= 2) {
    return quote;
  }
  return { ...quote, kits: kitsFor(category, brief) };
}

export function previewBrief(category: CategoryId, brief?: string): string {
  const text = brief?.trim();
  if (text && text.length >= 4) return text;
  return EXAMPLES[category];
}

window.CA_DATA = (() => {
  const TEAMS = [
    { id: "mc-a", name: "司儀 A 隊", leads: ["5D01 陳紫澄", "3C01 陳卓翹"] },
    { id: "mc-b", name: "司儀 B 隊", leads: ["3C10 劉桓瑜", "4B11 黃焯珩"] },
    { id: "bs-a", name: "後台 A 隊", leads: ["5B02 莊雅庭", "4B25 劉燁基"] },
    { id: "bs-b", name: "後台 B 隊", leads: ["4C05 蔡杏兒", "4C02 陳思瑜"] },
    { id: "rc-a", name: "接待 A 隊", leads: ["4D21 冼逸熙", "4B09 李寶琪"] },
    { id: "rc-b", name: "接待 B 隊", leads: ["5D10 楊瑋晴", "3C08 林穎琦"] }
  ];

  // Real verified teacher directory (supports alphanumeric codes like WKW2)
  const TEACHERS = [
    { code: "LFL", name: "劉寶盈老師", englishName: "Ms. Lau", role: "CA Teacher in Charge", department: "Courtesy Ambassadors", avatar: "劉" },
    { code: "LCY", name: "賴志遠副校長", englishName: "Vice Principal Lai", role: "Vice Principal · CA Teacher", department: "Courtesy Ambassadors", avatar: "賴" },
    { code: "THY", name: "唐可欣老師", englishName: "Ms. Tong", role: "CA Teacher", department: "Courtesy Ambassadors", avatar: "唐" },
    { code: "SMK", name: "蘇美琪老師", englishName: "Ms. So", role: "Host Teacher", department: "Science", avatar: "蘇" },
    { code: "WBH", name: "黃碧霞老師", englishName: "Ms. Wong", role: "Host Teacher", department: "Physical Education", avatar: "黃" },
    { code: "NCL", name: "吳卓龍老師", englishName: "Mr. Ng", role: "Host Teacher", department: "Mathematics", avatar: "吳" },
    { code: "WKW2", name: "黃冠榮老師", englishName: "Mr. Wong", role: "Host Teacher", department: "Mathematics", avatar: "黃" },
    { code: "TSL", name: "音響統籌老師", englishName: "Audio Lead", role: "AV & Sound Support", department: "Info Day Support", avatar: "音" },
    { code: "WHJK", name: "表演統籌老師", englishName: "Performance Lead", role: "Performance Coordinator", department: "Info Day Support", avatar: "表" }
  ];

  // 100% real CA roster from member_list_of_Courtesy_Ambassadors.xlsx + verified Info Day / Term 1 additions (1D14, 1D09, 1B03, 2C01)
  const MEMBERS = [
    // 主席 (3)
    { id: "5A12", gender: "M", cls: "5A", no: "12", name: "陳加森", team: "主席", role: "主席", adminRole: "Event Lead", attendanceCount: 14, campusTour: true, growthLogged: true, ledEvent: true },
    { id: "5A06", gender: "F", cls: "5A", no: "6", name: "王希澄", team: "主席", role: "主席", adminRole: "Event Lead", attendanceCount: 13, campusTour: true, growthLogged: true, ledEvent: true },
    { id: "5A29", gender: "M", cls: "5A", no: "29", name: "胡尊", team: "主席", role: "主席", adminRole: "Event Lead", attendanceCount: 12, campusTour: true, growthLogged: true, ledEvent: true },

    // 司儀 A 隊 (14 operational)
    { id: "5D01", gender: "F", cls: "5D", no: "1", name: "陳紫澄", team: "司儀 A 隊", role: "正隊長", adminRole: "Co-Lead", attendanceCount: 8, campusTour: true, growthLogged: true, ledEvent: true },
    { id: "3C01", gender: "F", cls: "3C", no: "1", name: "陳卓翹", team: "司儀 A 隊", role: "副隊長", adminRole: "Co-Lead", attendanceCount: 9, campusTour: true, growthLogged: true, ledEvent: true },
    { id: "3D05", gender: "F", cls: "3D", no: "5", name: "李梓晴", team: "司儀 A 隊", role: "組員", adminRole: "", attendanceCount: 6, campusTour: true, growthLogged: true, ledEvent: false },
    { id: "3C12", gender: "F", cls: "3C", no: "12", name: "梁穎晞", team: "司儀 A 隊", role: "組員", adminRole: "", attendanceCount: 7, campusTour: true, growthLogged: true, ledEvent: false },
    { id: "1D14", gender: "F", cls: "1D", no: "14", name: "黃芷琳", team: "司儀 A 隊", role: "組員", adminRole: "", attendanceCount: 4, campusTour: false, growthLogged: false, ledEvent: false },
    { id: "5B08", gender: "F", cls: "5B", no: "8", name: "吳思瑩", team: "司儀 A 隊", role: "Core 資深司儀", adminRole: "Core", attendanceCount: 9, campusTour: true, growthLogged: true, ledEvent: true },
    { id: "5B05", gender: "F", cls: "5B", no: "5", name: "林允祈", team: "司儀 A 隊", role: "Core 資深司儀", adminRole: "Core", attendanceCount: 8, campusTour: true, growthLogged: true, ledEvent: false },
    { id: "1D05", gender: "F", cls: "1D", no: "5", name: "莊可柔", team: "司儀 A 隊", role: "組員", adminRole: "", attendanceCount: 5, campusTour: true, growthLogged: true, ledEvent: false },
    { id: "1C15", gender: "F", cls: "1C", no: "15", name: "安千悠", team: "司儀 A 隊", role: "組員", adminRole: "", attendanceCount: 5, campusTour: false, growthLogged: true, ledEvent: false },
    { id: "2B15", gender: "F", cls: "2B", no: "15", name: "曾崧茵", team: "司儀 A 隊", role: "組員", adminRole: "", attendanceCount: 6, campusTour: true, growthLogged: true, ledEvent: false },
    { id: "3A16", gender: "M", cls: "3A", no: "16", name: "傅俊耀", team: "司儀 A 隊", role: "組員", adminRole: "", attendanceCount: 5, campusTour: false, growthLogged: false, ledEvent: false },
    { id: "2B02", gender: "F", cls: "2B", no: "2", name: "陳天頣", team: "司儀 A 隊", role: "組員", adminRole: "", attendanceCount: 4, campusTour: true, growthLogged: true, ledEvent: false },
    { id: "3B02", gender: "F", cls: "3B", no: "2", name: "陳芷恩", team: "司儀 A 隊", role: "組員", adminRole: "", attendanceCount: 4, campusTour: false, growthLogged: false, ledEvent: false },
    { id: "3B03", gender: "F", cls: "3B", no: "3", name: "陳慧思", team: "司儀 A 隊", role: "組員", adminRole: "", attendanceCount: 4, campusTour: false, growthLogged: true, ledEvent: false },

    // 司儀 B 隊 (14 operational)
    { id: "3C10", gender: "F", cls: "3C", no: "10", name: "劉桓瑜", team: "司儀 B 隊", role: "正隊長", adminRole: "Co-Lead", attendanceCount: 8, campusTour: true, growthLogged: true, ledEvent: true },
    { id: "4B11", gender: "F", cls: "4B", no: "11", name: "黃焯珩", team: "司儀 B 隊", role: "副隊長", adminRole: "Co-Lead", attendanceCount: 7, campusTour: false, growthLogged: true, ledEvent: true },
    { id: "1D03", gender: "F", cls: "1D", no: "3", name: "陳韻而", team: "司儀 B 隊", role: "組員", adminRole: "", attendanceCount: 6, campusTour: true, growthLogged: true, ledEvent: false },
    { id: "1D04", gender: "F", cls: "1D", no: "4", name: "陳梓嫣", team: "司儀 B 隊", role: "組員", adminRole: "", attendanceCount: 6, campusTour: true, growthLogged: true, ledEvent: false },
    { id: "1D09", gender: "F", cls: "1D", no: "9", name: "劉紫琳", team: "司儀 B 隊", role: "組員", adminRole: "", attendanceCount: 2, campusTour: false, growthLogged: false, ledEvent: false },
    { id: "1B03", gender: "F", cls: "1B", no: "3", name: "鄭韻", team: "司儀 B 隊", role: "組員", adminRole: "", attendanceCount: 1, campusTour: false, growthLogged: false, ledEvent: false },
    { id: "1A05", gender: "F", cls: "1A", no: "5", name: "劉梓彤", team: "司儀 B 隊", role: "組員", adminRole: "", attendanceCount: 4, campusTour: false, growthLogged: false, ledEvent: false },
    { id: "1B11", gender: "F", cls: "1B", no: "11", name: "鄧紫筠", team: "司儀 B 隊", role: "組員", adminRole: "", attendanceCount: 4, campusTour: true, growthLogged: false, ledEvent: false },
    { id: "1B13", gender: "F", cls: "1B", no: "13", name: "曹康晴", team: "司儀 B 隊", role: "組員", adminRole: "", attendanceCount: 5, campusTour: true, growthLogged: true, ledEvent: false },
    { id: "1C10", gender: "F", cls: "1C", no: "10", name: "劉栩淳", team: "司儀 B 隊", role: "組員", adminRole: "", attendanceCount: 4, campusTour: false, growthLogged: false, ledEvent: false },
    { id: "2A01", gender: "F", cls: "2A", no: "1", name: "陳芷馨", team: "司儀 B 隊", role: "組員", adminRole: "", attendanceCount: 5, campusTour: true, growthLogged: true, ledEvent: false },
    { id: "2A06", gender: "F", cls: "2A", no: "6", name: "林芷喬", team: "司儀 B 隊", role: "組員", adminRole: "", attendanceCount: 4, campusTour: false, growthLogged: true, ledEvent: false },
    { id: "2A10", gender: "F", cls: "2A", no: "10", name: "吳芯瑜", team: "司儀 B 隊", role: "組員", adminRole: "", attendanceCount: 4, campusTour: false, growthLogged: false, ledEvent: false },
    { id: "3C03", gender: "F", cls: "3C", no: "3", name: "趙䔝楹", team: "司儀 B 隊", role: "組員", adminRole: "", attendanceCount: 7, campusTour: true, growthLogged: true, ledEvent: false },

    // 後台 A 隊 (13 operational)
    { id: "5B02", gender: "F", cls: "5B", no: "2", name: "莊雅庭", team: "後台 A 隊", role: "正隊長", adminRole: "Co-Lead", attendanceCount: 10, campusTour: true, growthLogged: true, ledEvent: true },
    { id: "4B25", gender: "M", cls: "4B", no: "25", name: "劉燁基", team: "後台 A 隊", role: "副隊長", adminRole: "Co-Lead", attendanceCount: 9, campusTour: true, growthLogged: true, ledEvent: true },
    { id: "5D06", gender: "F", cls: "5D", no: "6", name: "宋卓瑜", team: "後台 A 隊", role: "組員", adminRole: "", attendanceCount: 7, campusTour: true, growthLogged: true, ledEvent: false },
    { id: "5A14", gender: "M", cls: "5A", no: "14", name: "陳銳濤", team: "後台 A 隊", role: "組員", adminRole: "", attendanceCount: 6, campusTour: true, growthLogged: true, ledEvent: false },
    { id: "5A03", gender: "F", cls: "5A", no: "3", name: "盧奕帆", team: "後台 A 隊", role: "組員", adminRole: "", attendanceCount: 6, campusTour: false, growthLogged: true, ledEvent: false },
    { id: "5A01", gender: "F", cls: "5A", no: "1", name: "何秉諾", team: "後台 A 隊", role: "組員", adminRole: "", attendanceCount: 6, campusTour: true, growthLogged: true, ledEvent: false },
    { id: "5A20", gender: "M", cls: "5A", no: "20", name: "許俊熙", team: "後台 A 隊", role: "組員", adminRole: "", attendanceCount: 5, campusTour: false, growthLogged: false, ledEvent: false },
    { id: "5A04", gender: "F", cls: "5A", no: "4", name: "辛曉嵐", team: "後台 A 隊", role: "組員", adminRole: "", attendanceCount: 5, campusTour: true, growthLogged: true, ledEvent: false },
    { id: "5B06", gender: "F", cls: "5B", no: "6", name: "梁芷綝", team: "後台 A 隊", role: "組員", adminRole: "", attendanceCount: 5, campusTour: true, growthLogged: false, ledEvent: false },
    { id: "5C03", gender: "F", cls: "5C", no: "3", name: "張文希", team: "後台 A 隊", role: "組員", adminRole: "", attendanceCount: 5, campusTour: false, growthLogged: true, ledEvent: false },
    { id: "5C11", gender: "F", cls: "5C", no: "11", name: "曾凱雯", team: "後台 A 隊", role: "組員", adminRole: "", attendanceCount: 4, campusTour: true, growthLogged: false, ledEvent: false },
    { id: "4B15", gender: "M", cls: "4B", no: "15", name: "周柏喬", team: "後台 A 隊", role: "組員", adminRole: "", attendanceCount: 4, campusTour: false, growthLogged: false, ledEvent: false },
    { id: "4B22", gender: "M", cls: "4B", no: "22", name: "高苠朗", team: "後台 A 隊", role: "組員", adminRole: "", attendanceCount: 4, campusTour: false, growthLogged: true, ledEvent: false },

    // 後台 B 隊 (12 operational)
    { id: "4C05", gender: "F", cls: "4C", no: "5", name: "蔡杏兒", team: "後台 B 隊", role: "正隊長", adminRole: "Co-Lead", attendanceCount: 9, campusTour: true, growthLogged: true, ledEvent: true },
    { id: "4C02", gender: "F", cls: "4C", no: "2", name: "陳思瑜", team: "後台 B 隊", role: "副隊長", adminRole: "Co-Lead", attendanceCount: 5, campusTour: false, growthLogged: true, ledEvent: false },
    { id: "4C04", gender: "F", cls: "4C", no: "4", name: "張貝堯", team: "後台 B 隊", role: "組員", adminRole: "", attendanceCount: 5, campusTour: true, growthLogged: true, ledEvent: false },
    { id: "4C06", gender: "F", cls: "4C", no: "6", name: "馮馨菲", team: "後台 B 隊", role: "組員", adminRole: "", attendanceCount: 5, campusTour: true, growthLogged: false, ledEvent: false },
    { id: "4C08", gender: "F", cls: "4C", no: "8", name: "羅琋遙", team: "後台 B 隊", role: "組員", adminRole: "", attendanceCount: 4, campusTour: false, growthLogged: false, ledEvent: false },
    { id: "4C13", gender: "F", cls: "4C", no: "13", name: "楊萬彤", team: "後台 B 隊", role: "組員", adminRole: "", attendanceCount: 5, campusTour: true, growthLogged: true, ledEvent: false },
    { id: "4D02", gender: "F", cls: "4D", no: "2", name: "李慧敏", team: "後台 B 隊", role: "組員", adminRole: "", attendanceCount: 4, campusTour: false, growthLogged: false, ledEvent: false },
    { id: "4D07", gender: "F", cls: "4D", no: "7", name: "黃詩翹", team: "後台 B 隊", role: "組員", adminRole: "", attendanceCount: 5, campusTour: true, growthLogged: true, ledEvent: false },
    { id: "4D10", gender: "F", cls: "4D", no: "10", name: "楊芯蕾", team: "後台 B 隊", role: "組員", adminRole: "", attendanceCount: 4, campusTour: false, growthLogged: true, ledEvent: false },
    { id: "4D15", gender: "M", cls: "4D", no: "15", name: "周逸熹", team: "後台 B 隊", role: "組員", adminRole: "", attendanceCount: 4, campusTour: false, growthLogged: false, ledEvent: false },
    { id: "3D21", gender: "M", cls: "3D", no: "21", name: "何諾琛", team: "後台 B 隊", role: "組員", adminRole: "", attendanceCount: 5, campusTour: true, growthLogged: false, ledEvent: false },
    { id: "3D23", gender: "M", cls: "3D", no: "23", name: "林子生", team: "後台 B 隊", role: "組員", adminRole: "", attendanceCount: 4, campusTour: false, growthLogged: false, ledEvent: false },

    // 接待 A 隊 (13 operational)
    { id: "4D21", gender: "M", cls: "4D", no: "21", name: "冼逸熙", team: "接待 A 隊", role: "正隊長", adminRole: "Co-Lead", attendanceCount: 10, campusTour: true, growthLogged: true, ledEvent: true },
    { id: "4B09", gender: "F", cls: "4B", no: "9", name: "李寶琪", team: "接待 A 隊", role: "副隊長", adminRole: "Co-Lead", attendanceCount: 8, campusTour: true, growthLogged: true, ledEvent: true },
    { id: "2D08", gender: "F", cls: "2D", no: "8", name: "吳卓瑜", team: "接待 A 隊", role: "組員", adminRole: "", attendanceCount: 6, campusTour: true, growthLogged: true, ledEvent: false },
    { id: "2C06", gender: "F", cls: "2C", no: "6", name: "張森雅", team: "接待 A 隊", role: "組員", adminRole: "", attendanceCount: 6, campusTour: true, growthLogged: true, ledEvent: false },
    { id: "2D12", gender: "F", cls: "2D", no: "12", name: "黃苡平", team: "接待 A 隊", role: "組員", adminRole: "", attendanceCount: 6, campusTour: true, growthLogged: true, ledEvent: false },
    { id: "1D06", gender: "F", cls: "1D", no: "6", name: "關伊晴", team: "接待 A 隊", role: "組員", adminRole: "", attendanceCount: 6, campusTour: true, growthLogged: false, ledEvent: false },
    { id: "4A14", gender: "M", cls: "4A", no: "14", name: "許絡琋", team: "接待 A 隊", role: "組員", adminRole: "", attendanceCount: 6, campusTour: true, growthLogged: true, ledEvent: false },
    { id: "4B03", gender: "F", cls: "4B", no: "3", name: "傅敏思", team: "接待 A 隊", role: "組員", adminRole: "", attendanceCount: 5, campusTour: true, growthLogged: true, ledEvent: false },
    { id: "4A09", gender: "F", cls: "4A", no: "9", name: "黃琛如", team: "接待 A 隊", role: "組員", adminRole: "", attendanceCount: 5, campusTour: true, growthLogged: false, ledEvent: false },
    { id: "2B04", gender: "F", cls: "2B", no: "4", name: "陳熙雯", team: "接待 A 隊", role: "組員", adminRole: "", attendanceCount: 4, campusTour: true, growthLogged: false, ledEvent: false },
    { id: "2B06", gender: "F", cls: "2B", no: "6", name: "霍曉彤", team: "接待 A 隊", role: "組員", adminRole: "", attendanceCount: 5, campusTour: true, growthLogged: true, ledEvent: false },
    { id: "2B12", gender: "F", cls: "2B", no: "12", name: "麥善喻", team: "接待 A 隊", role: "組員", adminRole: "", attendanceCount: 4, campusTour: false, growthLogged: false, ledEvent: false },
    { id: "2B21", gender: "M", cls: "2B", no: "21", name: "郭俊希", team: "接待 A 隊", role: "組員", adminRole: "", attendanceCount: 5, campusTour: true, growthLogged: false, ledEvent: false },

    // 接待 B 隊 (13 operational)
    { id: "5D10", gender: "F", cls: "5D", no: "10", name: "楊瑋晴", team: "接待 B 隊", role: "正隊長", adminRole: "Co-Lead", attendanceCount: 8, campusTour: true, growthLogged: true, ledEvent: true },
    { id: "3C08", gender: "F", cls: "3C", no: "8", name: "林穎琦", team: "接待 B 隊", role: "副隊長", adminRole: "Co-Lead", attendanceCount: 7, campusTour: true, growthLogged: true, ledEvent: false },
    { id: "2C01", gender: "F", cls: "2C", no: "1", name: "陳芊因", team: "接待 B 隊", role: "組員", adminRole: "", attendanceCount: 1, campusTour: false, growthLogged: false, ledEvent: false },
    { id: "2D01", gender: "F", cls: "2D", no: "1", name: "張穎琳", team: "接待 B 隊", role: "組員", adminRole: "", attendanceCount: 5, campusTour: true, growthLogged: false, ledEvent: false },
    { id: "2D04", gender: "F", cls: "2D", no: "4", name: "林焯瑤", team: "接待 B 隊", role: "組員", adminRole: "", attendanceCount: 5, campusTour: true, growthLogged: true, ledEvent: false },
    { id: "2D05", gender: "F", cls: "2D", no: "5", name: "劉諺旻", team: "接待 B 隊", role: "組員", adminRole: "", attendanceCount: 5, campusTour: true, growthLogged: false, ledEvent: false },
    { id: "2D06", gender: "F", cls: "2D", no: "6", name: "劉盈瑩", team: "接待 B 隊", role: "組員", adminRole: "", attendanceCount: 6, campusTour: true, growthLogged: true, ledEvent: false },
    { id: "2D14", gender: "F", cls: "2D", no: "14", name: "曾紫瑜", team: "接待 B 隊", role: "組員", adminRole: "", attendanceCount: 6, campusTour: true, growthLogged: true, ledEvent: false },
    { id: "3B07", gender: "F", cls: "3B", no: "7", name: "郭靜琳", team: "接待 B 隊", role: "組員", adminRole: "", attendanceCount: 5, campusTour: true, growthLogged: true, ledEvent: false },
    { id: "3B11", gender: "F", cls: "3B", no: "11", name: "雷晞悠", team: "接待 B 隊", role: "組員", adminRole: "", attendanceCount: 4, campusTour: false, growthLogged: false, ledEvent: false },
    { id: "3B13", gender: "F", cls: "3B", no: "13", name: "王千甄", team: "接待 B 隊", role: "組員", adminRole: "", attendanceCount: 4, campusTour: true, growthLogged: false, ledEvent: false },
    { id: "3B14", gender: "F", cls: "3B", no: "14", name: "庾心悅", team: "接待 B 隊", role: "組員", adminRole: "", attendanceCount: 4, campusTour: false, growthLogged: true, ledEvent: false },
    { id: "3B29", gender: "M", cls: "3B", no: "29", name: "趙昱瑋", team: "接待 B 隊", role: "組員", adminRole: "", attendanceCount: 4, campusTour: false, growthLogged: false, ledEvent: false },

    // Redistributed into active rotation teams (zero 非輪值)
    { id: "3C05", gender: "F", cls: "3C", no: "5", name: "江靖橦", team: "司儀 A 隊", role: "組員", adminRole: "", attendanceCount: 3, campusTour: false, growthLogged: false, ledEvent: false },
    { id: "3D11", gender: "F", cls: "3D", no: "11", name: "曾偉欣", team: "司儀 B 隊", role: "組員", adminRole: "", attendanceCount: 3, campusTour: false, growthLogged: false, ledEvent: false },
    { id: "3D13", gender: "F", cls: "3D", no: "13", name: "王煒楨", team: "後台 A 隊", role: "組員", adminRole: "", attendanceCount: 2, campusTour: false, growthLogged: false, ledEvent: false },
    { id: "3D31", gender: "M", cls: "3D", no: "31", name: "鄧達熙", team: "後台 B 隊", role: "組員", adminRole: "", attendanceCount: 2, campusTour: false, growthLogged: false, ledEvent: false },
    { id: "3D33", gender: "M", cls: "3D", no: "33", name: "胡天佑", team: "接待 A 隊", role: "組員", adminRole: "", attendanceCount: 2, campusTour: false, growthLogged: false, ledEvent: false }
  ];

  const EVENTS = [
    {
      id: "ev-assembly-1123",
      name: "早會頒獎",
      nameEn: "Morning Assembly Awards",
      category: "早會頒獎",
      categoryTag: "assembly",
      track: "Standard",
      isPast: false,
      dateIso: "2026-11-23",
      dateShort: "23/11 (Mon)",
      dateStamp: "23/11/26",
      date: "2026-11-23（一）",
      assembly: "07:45",
      timeRange: "07:45–08:15",
      venue: "下禮堂",
      venueEn: "Lower Hall",
      leadId: "5A12",
      leadIds: ["5A12"],
      lead: "陳加森 5A12",
      teacherCodes: ["LFL", "SMK"],
      hostTeacher: "SMK 蘇美琪",
      caTeacher: "LFL 劉寶盈老師",
      guest: "鄭校長",
      briefApproved: false,
      briefApprovedAt: "",
      brief: {
        timeVenue: "07:45 下禮堂集合（07:50 候場）",
        scale: "全校早會，3 輪共 13 項頒獎（11 位同學）",
        staffEquip: "司儀 A 隊（2 人輪值、1 人後備）、後台 A 隊（4 人），下禮堂備 2 支咪高峰",
        authority: "後台可自行微調領獎隊列；司儀按核對名單讀音為準，未核實代領須先問 SMK",
        contingency: "Event Lead 陳加森第三輪領獎前交由 5B02 莊雅庭暫代；預留 1D14 黃芷琳作後備司儀",
        contact: "5A12 陳加森、LFL 劉寶盈老師"
      },
      noticeFields: {
        time: "07:45",
        venue: "下禮堂台側",
        contact: "3C01 陳卓翹 / 5B02 莊雅庭"
      },
      script: {
        opening: "各位老師、各位同學，早晨。今日早會將進行早會頒獎，謹代表學校恭請鄭校長上台頒發獎項。",
        handoverNote: "陳加森（5A12）與胡尊（5A29）上台領獎前，由 5B02 莊雅庭接手台側控場。",
        closing: "再次恭喜以上各位得獎同學，亦多謝鄭校長頒獎。請各位得獎同學於早會完結後留步台前，與鄭校長合照留念。"
      },
      dutyTeams: [
        {
          teamId: "mc-a",
          teamName: "司儀 A 隊",
          coLeads: "5D01 陳紫澄、3C01 陳卓翹",
          members: [
            { id: "3D05", role: "主持 1", onDuty: true, status: "attended" },
            { id: "3C12", role: "台側提示", onDuty: true, status: "attended" },
            { id: "1D14", role: "後備司儀", onDuty: true, status: "attended" },
            { id: "5D01", role: "正隊長跟進", onDuty: true, status: "off" },
            { id: "3C01", role: "副隊長統籌", onDuty: true, status: "attended" },
            { id: "1D05", role: "本場輪休", onDuty: false, status: "excluded" },
            { id: "1C15", role: "本場輪休", onDuty: false, status: "excluded" },
            { id: "2B15", role: "本場輪休", onDuty: false, status: "excluded" },
            { id: "3A16", role: "本場輪休", onDuty: false, status: "excluded" },
            { id: "2B02", role: "本場輪休", onDuty: false, status: "excluded" },
            { id: "3B02", role: "本場輪休", onDuty: false, status: "excluded" },
            { id: "3B03", role: "本場輪休", onDuty: false, status: "excluded" },
            { id: "5B08", role: "Core 輪休", onDuty: false, status: "excluded" },
            { id: "5B05", role: "Core 輪休", onDuty: false, status: "excluded" }
          ]
        },
        {
          teamId: "bs-a",
          teamName: "後台 A 隊",
          coLeads: "5B02 莊雅庭、4B25 劉燁基",
          members: [
            { id: "5B02", role: "正隊長 / 第三輪暫代", onDuty: true, status: "attended" },
            { id: "4B25", role: "副隊長支援", onDuty: true, status: "attended" },
            { id: "5D06", role: "得獎者點名", onDuty: true, status: "attended" },
            { id: "5A14", role: "獎狀排序與遞獎", onDuty: true, status: "attended" },
            { id: "5A03", role: "上落台引導", onDuty: true, status: "attended" },
            { id: "5A01", role: "早會後合影引導", onDuty: true, status: "covering" },
            { id: "5A20", role: "本場輪休", onDuty: false, status: "excluded" },
            { id: "5A04", role: "本場輪休", onDuty: false, status: "excluded" },
            { id: "5B06", role: "本場輪休", onDuty: false, status: "excluded" },
            { id: "5C03", role: "本場輪休", onDuty: false, status: "excluded" },
            { id: "5C11", role: "本場輪休", onDuty: false, status: "excluded" },
            { id: "4B15", role: "本場輪休", onDuty: false, status: "excluded" },
            { id: "4B22", role: "本場輪休", onDuty: false, status: "excluded" }
          ]
        }
      ],
      guests: [
        { name: "鄭校長", title: "校長", role: "頒獎嘉賓", arrived: true }
      ],
      awardRounds: [
        {
          id: "r1",
          title: "第一輪：初中科學線上自學計劃 2026（Outstanding Award）",
          leadIn: "以下頒發初中科學線上自學計劃 2026 Outstanding Award，請獲獎同學上台領獎：",
          note: "共 1 位得獎者",
          awardees: [
            { id: "aw-1", cls: "4A", name: "黎睿添", subject: "科學科", level: "Outstanding Award", note: "", status: "arrived" }
          ]
        },
        {
          id: "r2",
          title: "第二輪：香港科技大學雙修課程（Outstanding Performance Award）",
          leadIn: "以下頒發香港科技大學雙修課程 Outstanding Performance Award，請下列獲獎同學上台領獎：",
          note: "2 位上台，1 位已畢業延後",
          awardees: [
            { id: "aw-2", cls: "5A", name: "吳俊諺", subject: "數學科", level: "Level 1", note: "重複得獎", status: "arrived" },
            { id: "aw-3", cls: "6A", name: "王銘愷", subject: "物理科", level: "Level 1", note: "重複得獎", status: "arrived" },
            { id: "aw-4", cls: "校友", name: "祝子軒", subject: "化學科", level: "Level 2", note: "已畢業延後", status: "deferred" }
          ]
        },
        {
          id: "r3",
          title: "第三輪：香港中文大學理學院少年英才科學院課程（Distinction）",
          leadIn: "以下頒發香港中文大學理學院少年英才科學院課程 Distinction，請下列獲獎同學上台領獎：",
          note: "Event Lead 陳加森與胡尊同輪領獎，由 5B02 莊雅庭暫代控場",
          awardees: [
            { id: "aw-5", cls: "5A", name: "王姿曼", subject: "科學院課程", level: "Distinction", note: "", status: "arrived" },
            { id: "aw-6", cls: "5A", name: "趙凱彤", subject: "科學院課程", level: "Distinction", note: "", status: "arrived" },
            { id: "aw-7", cls: "5A", name: "陳加森", subject: "科學院課程", level: "Distinction", note: "Event Lead 須先交接", status: "arrived" },
            { id: "aw-8", cls: "5A", name: "孔德浠", subject: "科學院課程", level: "Distinction", note: "", status: "arrived" },
            { id: "aw-9", cls: "5A", name: "吳俊諺", subject: "科學院課程", level: "Distinction", note: "重複得獎", status: "arrived" },
            { id: "aw-10", cls: "5A", name: "胡尊", subject: "科學院課程", level: "Distinction", note: "", status: "pending" },
            { id: "aw-11", cls: "5A", name: "姚旨翘", subject: "科學院課程", level: "Distinction", note: "需核讀音", status: "arrived" },
            { id: "aw-12", cls: "6A", name: "李欣庭", subject: "科學院課程", level: "Distinction", note: "", status: "arrived" },
            { id: "aw-13", cls: "6A", name: "李鐳", subject: "科學院課程", level: "Distinction", note: "", status: "arrived" },
            { id: "aw-14", cls: "6A", name: "王銘愷", subject: "科學院課程", level: "Distinction", note: "重複得獎", status: "arrived" }
          ]
        }
      ]
    },
    {
      id: "ev-pe-1208",
      name: "體育科早會頒獎",
      nameEn: "PE Morning Assembly Awards",
      category: "早會頒獎",
      categoryTag: "assembly",
      track: "Standard",
      isPast: false,
      dateIso: "2026-12-08",
      dateShort: "08/12 (Tue)",
      dateStamp: "08/12/26",
      date: "2026-12-08（二）校外評核日",
      assembly: "07:45",
      timeRange: "07:45–08:10",
      venue: "下禮堂",
      venueEn: "Lower Hall",
      leadId: "5A12",
      leadIds: ["5A12"],
      lead: "陳加森 5A12",
      teacherCodes: ["LFL", "WBH"],
      hostTeacher: "WBH 黃碧霞",
      caTeacher: "LFL 劉寶盈老師",
      guest: "鄭校長",
      briefApproved: true,
      briefApprovedAt: "LFL 12/04 Confirmed",
      brief: {
        timeVenue: "07:45 下禮堂集合，配合校外評核日流程",
        scale: "全校早會體育科頒獎，3 位得獎同學",
        staffEquip: "Core 資深司儀 2 人（5B08 吳思瑩、5B05 林允祈）、後台 A 隊 3 人",
        authority: "司儀及後台按 12/07 午膳 Briefing 節奏直接推進，無須層層請示",
        contingency: "評核嘉賓在場，如有臨時加插致辭，由司儀即時調整過渡句",
        contact: "5A12 陳加森、LFL 劉寶盈老師、WBH 黃碧霞老師"
      },
      noticeFields: {
        time: "07:45",
        venue: "下禮堂台側",
        contact: "5B02 莊雅庭"
      },
      script: {
        opening: "各位老師、各位同學，早晨。今日早會將進行體育科早會頒獎，謹代表學校恭請鄭校長上台頒發獎項。",
        handoverNote: "",
        closing: "再次恭喜各位體育科得獎同學，亦多謝鄭校長頒獎。請得獎同學於早會後留步台前合照。"
      },
      dutyTeams: [
        {
          teamId: "mc-core",
          teamName: "Core 資深司儀調派",
          coLeads: "由 Event Lead 直接與資深司儀確認",
          members: [
            { id: "5B08", role: "主持 1", onDuty: true, status: "attended" },
            { id: "5B05", role: "主持 2", onDuty: true, status: "attended" }
          ]
        },
        {
          teamId: "bs-a",
          teamName: "後台 A 隊",
          coLeads: "5B02 莊雅庭、4B25 劉燁基",
          members: [
            { id: "5B02", role: "正隊長 / 點名", onDuty: true, status: "attended" },
            { id: "5D06", role: "獎項遞交", onDuty: true, status: "attended" },
            { id: "5A14", role: "舞台引導", onDuty: true, status: "attended" }
          ]
        }
      ],
      guests: [
        { name: "鄭校長", title: "校長", role: "頒獎嘉賓", arrived: true }
      ],
      awardRounds: [
        {
          id: "pe-r1",
          title: "體育科校外賽事獎項",
          leadIn: "以下頒發體育科校外賽事獎項，請下列獲獎同學上台領獎：",
          note: "3 位得獎者",
          awardees: [
            { id: "pe-1", cls: "5D", name: "凌卓桐", subject: "體育科", level: "校際田徑獎項", note: "", status: "arrived" },
            { id: "pe-2", cls: "2B", name: "蘇心兒", subject: "體育科", level: "校際游泳獎項", note: "", status: "arrived" },
            { id: "pe-3", cls: "2C", name: "凌卓楠", subject: "體育科", level: "校際田徑獎項", note: "", status: "pending" }
          ]
        }
      ]
    },
    {
      id: "ev-math-1205",
      name: "小學數學挑戰賽",
      nameEn: "Primary Maths Challenge",
      category: "校外比賽接待",
      categoryTag: "competition",
      track: "Special",
      isPast: false,
      dateIso: "2026-12-05",
      dateShort: "05/12 (Sat)",
      dateStamp: "05/12/26",
      date: "2026-12-05（六）",
      assembly: "08:00",
      timeRange: "08:00–09:30（僅早段登記）",
      venue: "校門及地下大堂",
      venueEn: "Main Gate & Ground Lobby",
      leadId: "5A12",
      leadIds: ["5A12"],
      lead: "陳加森 5A12",
      teacherCodes: ["LCY", "NCL", "WKW2"],
      hostTeacher: "NCL 吳卓龍、WKW2 黃冠榮",
      caTeacher: "LCY 賴志遠副校長",
      guest: "約 300 名小五及小六參賽學生",
      briefApproved: true,
      briefApprovedAt: "LCY 12/04 Confirmed",
      brief: {
        timeVenue: "08:00 地下大堂登記枱集合，09:30 準時收隊（不負責監考及還原）",
        scale: "約 300 名小五及小六參賽學生（禮堂及 101–106 室，試場編號 61）",
        staffEquip: "接待 A 隊正副隊長守總台 + 全會 Pool 短更 8 人；LCY 備妥 6 部手提電腦及 Excel",
        authority: "人龍過長可主動開新隊分流；可用手機聯絡現場負責人；漏帶准考證即轉交總台",
        contingency: "若早上 08:30 人流集中，由總台抽調 2 人到校門舉高指引牌分流",
        contact: "4D21 冼逸熙（現場總台）、5A12 陳加森、LCY 賴志遠副校長"
      },
      noticeFields: {
        time: "08:00",
        venue: "地下大堂登記枱",
        contact: "4D21 冼逸熙"
      },
      corePosts: [
        { id: "4D21", role: "總台負責（接待 A 隊正隊長）", status: "attended" },
        { id: "4B09", role: "電腦名單支援（接待 A 隊副隊長）", status: "attended" }
      ],
      poolShifts: [
        {
          id: "math-pool-1",
          title: "地下大堂電腦登記及校門分流",
          time: "08:00–09:30",
          venue: "地下大堂登記枱及校門",
          contactId: "4D21",
          contact: "4D21 冼逸熙",
          target: 8,
          authority: [
            "人龍過長可主動開新隊分流並高舉指引牌",
            "可用手機與 4D21 冼逸熙或總台即時聯絡",
            "遇參賽生漏帶准考證或名單不符，請直接引導至總台由老師處理"
          ],
          claimedIds: ["2D08", "2C06", "2D12", "1D06", "4A14", "4B03"],
          leaveIds: []
        }
      ]
    },
    {
      id: "ev-infoday-1120",
      name: "資訊日",
      nameEn: "Info Day",
      category: "大型校內開放日",
      categoryTag: "carnival",
      track: "Special",
      isPast: true,
      dateIso: "2026-11-20",
      dateShort: "20–21/11",
      dateStamp: "20–21/11/26",
      date: "2026-11-20（五）至 21（六）",
      assembly: "08:00 / 12:45",
      timeRange: "跨兩日共 4 個時段",
      venue: "305/306 基地、校門、禮堂及全校各區",
      venueEn: "Rooms 305/306 Base, Gate, Hall & Campus Zones",
      leadId: "5A12",
      leadIds: ["5A12", "5A06"],
      lead: "陳加森 5A12",
      teacherCodes: ["LCY", "LFL", "TSL", "WHJK"],
      hostTeacher: "LCY 賴志遠副校長",
      caTeacher: "LFL 劉寶盈老師",
      guest: "週五 7 間小學 427 人；週六公眾家長及小學生",
      briefApproved: true,
      briefApprovedAt: "LCY 11/19 Confirmed",
      brief: {
        timeVenue: "兩日上午 08:00、下午 12:45 到 305/306 室報到及領證",
        scale: "週五 7 間小學 23 隊共 427 名小學生；週六公眾講座、公開課、模擬面試及導賞",
        staffEquip: "按四個半日更分區認領；導賞須另簽收 Campus Tour Card；表演區備 2 支咪高峰",
        authority: "每站進出點算人數；遇走散、受傷或撞房即報當區老師，勿自行改路線",
        contingency: "週六 11:15 講座散場後只餘 45 分鐘翻場作 12:00 1D 公開課，禮堂組優先分工搬位及測機",
        contact: "305/306 基地統籌、5A12 陳加森、LCY 賴志遠副校長"
      },
      noticeFields: {
        time: "上午 08:00 / 下午 12:45",
        venue: "305/306 室工作基地",
        contact: "4D21 冼逸熙 / 5B02 莊雅庭"
      },
      dayShifts: [
        {
          id: "fri-am",
          label: "Fri AM · 08:00",
          summary: "5 隊小學生到校（93 人）",
          zones: [
            {
              id: "id-fri-am-1",
              title: "校門及禮堂分組（A1–A4、B1）",
              time: "08:00–12:00",
              venue: "校門及禮堂",
              contactId: "4D21",
              contact: "4D21 冼逸熙",
              desc: "舉組牌按姓名及組碼分組，簡介後帶往體驗課，完結於排球場交接予小學老師。",
              target: 8,
              claimedIds: ["4D21", "2D08", "2C06", "1D06", "4A14", "2B06"],
              authority: [
                "每次出房及換站均點算人數，帶隊同學須跟入體驗課",
                "可輪流短暫離室飲水（15 分鐘內返回）",
                "青松 B1 時間如有調整，以當朝 306 室核對表為準"
              ]
            },
            {
              id: "id-fri-am-2",
              title: "305/306 工作基地及物資簽收",
              time: "08:00–12:00",
              venue: "305/306 室",
              contactId: "5B02",
              contact: "5B02 莊雅庭",
              desc: "分發工作人員證、Campus Tour Card 及後備組牌，協調輪休補位。",
              target: 4,
              claimedIds: ["5B02", "4B25", "5D06", "5A14"],
              authority: [
                "Campus Tour Card 領還須逐張簽收點算",
                "缺人時按基地名單即時補位，提醒同學離室帶走貴重物品"
              ]
            }
          ]
        },
        {
          id: "fri-pm",
          label: "Fri PM · 12:45",
          summary: "18 隊小學生到校（334 人）",
          zones: [
            {
              id: "id-fri-pm-1",
              title: "C / F 隊體驗及參觀帶隊（青小、卍慈）",
              time: "12:45–15:30",
              venue: "禮堂出發，排球場交接",
              contactId: "5D10",
              contact: "5D10 楊瑋晴",
              desc: "13:30 簡介後按「課、參觀、課」次序帶隊；青小家長於新翼有蓋操場另線接待。",
              target: 10,
              claimedIds: ["5D10", "3C08", "2D06", "2D14", "3B07", "2D04", "1D05"],
              authority: [
                "小學生不派禮品袋，家長袋於新翼另派",
                "如遇 C5 / G3 CAL 室時段重疊，即向 306 統籌確認改室"
              ]
            },
            {
              id: "id-fri-pm-2",
              title: "D / E / G 隊帶隊（羅陳楚思、胡少渠、台山）",
              time: "12:45–15:45",
              venue: "禮堂出發，排球場交接",
              contactId: "4B09",
              contact: "4B09 李寶琪",
              desc: "D / E 隊「課、課、參觀」；台山 G1–G3 14:30 簡介後一節課加兩站參觀。",
              target: 10,
              claimedIds: ["4B09", "4B03", "2D12", "4A09", "2B04", "2D01", "2D05"],
              authority: [
                "台山尾段時間緊迫，不得自行省站，交接前先通知排球場老師",
                "學生須由小學隨隊老師點收，不可直接散隊"
              ]
            }
          ]
        },
        {
          id: "sat-am",
          label: "Sat AM · 08:00",
          summary: "公眾開放日 · 上午場",
          zones: [
            {
              id: "id-sat-am-1",
              title: "校門接待（6 條分流隊）",
              time: "08:00–12:00",
              venue: "校門及大堂入口",
              contactId: "4D21",
              contact: "4D21 冼逸熙",
              desc: "按小學分 6 條隊核對名單、派發講座券、公開課券及家庭禮品袋；09:45 迎伍時暢及仁德團。",
              target: 8,
              claimedIds: ["4D21", "1D06", "2D08", "2C06", "2D12", "4A14"],
              authority: [
                "講座名單未見姓名不於隊首爭論，先登記照派講座券；問題個案交老師",
                "模擬面試須預先報名，不可現場加插"
              ]
            },
            {
              id: "id-sat-am-2",
              title: "禮堂簡介會（10:00）及 1D 公開課翻場（12:00）",
              time: "08:30–12:45",
              venue: "主禮堂",
              contactId: "5B02",
              contact: "5B02 莊雅庭",
              desc: "10:00 收券入座；11:15 散場後 45 分鐘內改設 U 形座位及 33 套學生桌椅，配合 TSL 測三屏幕。",
              target: 8,
              claimedIds: ["5B02", "4B25", "5D06", "5A14", "5A03", "5A01", "4C05"],
              authority: [
                "散場按老師指示開三邊出口分流",
                "45 分鐘翻場分搬椅、入場、設備三小組同步推進"
              ]
            },
            {
              id: "id-sat-am-3",
              title: "模擬面試支援（101–106 / 401–406 室）",
              time: "09:00–12:15",
              venue: "106（英）/ 406（中）準備室",
              contactId: "4C05",
              contact: "4C05 蔡杏兒",
              desc: "協助 09:30、10:30、11:30 三節核對名單及分組，跨樓層由面試老師帶隊。",
              target: 6,
              claimedIds: ["4C04", "4C06", "4C13", "4D07", "3D21"],
              authority: [
                "中英文輪次按最新準備室名單，不自行對調次序"
              ]
            },
            {
              id: "id-sat-am-4",
              title: "校園導賞（20 分鐘 Campus Tour Card）",
              time: "09:00–12:30",
              venue: "下禮堂近學生會集合點",
              contactId: "3C01",
              contact: "3C01 陳卓翹",
              desc: "按 3 條分流路線帶家長及小學生參觀校園並分享真實校園生活。",
              target: 6,
              claimedIds: ["3C01", "3D05", "3C12", "2B15", "3C03"],
              authority: [
                "持 Campus Tour Card 入特別室，離開必關門並點人數",
                "人多擠塞可先停留介紹校園生活，待統籌放行"
              ]
            }
          ]
        },
        {
          id: "sat-pm",
          label: "Sat PM · 12:45",
          summary: "公眾開放日 · 下午場",
          zones: [
            {
              id: "id-sat-pm-1",
              title: "禮堂還原及下午簡介會（14:00）",
              time: "12:45–15:30",
              venue: "主禮堂",
              contactId: "4B25",
              contact: "4B25 劉燁基",
              desc: "12:30 公開課後還原講座座位，14:00 收券入座及散場引導。",
              target: 6,
              claimedIds: ["4B25", "5A20", "5A04", "5B06", "5C03"],
              authority: [
                "13:00–13:30 分批午膳，禮堂入口保持至少 2 人留守"
              ]
            },
            {
              id: "id-sat-pm-2",
              title: "新翼有蓋操場咖啡角及爆谷",
              time: "12:45–15:30",
              venue: "新翼有蓋操場",
              contactId: "5D10",
              contact: "5D10 楊瑋晴",
              desc: "家長接待、核對 IG / Facebook 追蹤派發 Coffee Ticket 及協助爆谷人流；電源由 Yuki 跟進。",
              target: 5,
              claimedIds: ["5D10", "1D06", "2B12", "2B21"],
              authority: [
                "一個平台追蹤換一張 Coffee Ticket，兩個平台各一張",
                "請勿與下禮堂導賞集合點混淆"
              ]
            },
            {
              id: "id-sat-pm-3",
              title: "校務處外表演區（2 支咪高峰）",
              time: "13:00–15:30",
              venue: "校務處外空地",
              contactId: "3C10",
              contact: "3C10 劉桓瑜",
              desc: "配合 WHJK 老師支援樂隊、劍擊、街舞及花式跳繩，開場前 5 分鐘廣播，備 40–50 張椅。",
              target: 4,
              claimedIds: ["3C10", "1D03", "1D04"],
              authority: [
                "音響及 2 支咪由表演統籌協調，廣播前確認下一組已就位"
              ]
            }
          ]
        }
      ]
    }
  ];

  // Living one-page issue list (feeds automatic Reminder on matching event categories)
  const INITIAL_ISSUES = [
    {
      id: "iss-1",
      category: "早會頒獎",
      eventCategory: "早會頒獎",
      eventName: "早會頒獎 21/10",
      sourceEventName: "早會頒獎",
      sourceEventNameEn: "Morning Assembly Awards",
      sourceDate: "21/10",
      keep: "後台預先按輪次排好獎狀，換輪順暢無冷場",
      fix: "下禮堂僅 2 支咪高峰，請確認第三輪交接及預備名單讀音",
      fixEn: "Lower Hall has only 2 microphones: confirm Round 3 handover and verify pronunciation early.",
      author: "5A12",
      date: "2026-10-21"
    },
    {
      id: "iss-2",
      category: "校外比賽接待",
      eventCategory: "校外比賽接待",
      eventName: "陸運會小學接力接待 14/10",
      sourceEventName: "陸運會小學接力接待",
      sourceEventNameEn: "Sports Day Relay Reception",
      sourceDate: "14/10",
      keep: "組長提早 15 分鐘到校門迎隊，小學生無走散",
      fix: "排隊指引牌須高於視線，勿平放桌面被人群遮擋",
      fixEn: "Hold queue signs above eye level so they stay visible above the crowd.",
      author: "4D21",
      date: "2026-10-14"
    },
    {
      id: "iss-3",
      category: "大型校內開放日",
      eventCategory: "大型校內開放日",
      eventName: "資訊日 20–21/11（週五首日）",
      sourceEventName: "資訊日",
      sourceEventNameEn: "Info Day",
      sourceDate: "20–21/11",
      keep: "帶隊同學進體驗課後準時在排球場交接予小學老師",
      fix: "週六 12:00 公開課前只有 45 分鐘翻場，須分搬位及測機兩條線",
      fixEn: "Only 45 minutes to reset before Saturday 12:00 open lesson: split into seating and AV teams.",
      author: "5B02",
      date: "2026-11-20"
    }
  ];

  // Initial teammate recognitions
  const INITIAL_PRAISES = [
    {
      id: "pr-1",
      eventId: "ev-assembly-1123",
      eventName: "早會頒獎",
      nomineeId: "5B02",
      nomineeName: "莊雅庭",
      tag: "Quick Thinking",
      byId: "3D05",
      byName: "李梓晴",
      growth: ["Communication", "Problem Solving"],
      smooth: true,
      blocker: ""
    },
    {
      id: "pr-2",
      eventId: "ev-math-1205",
      eventName: "小學數學挑戰賽",
      nomineeId: "4D21",
      nomineeName: "冼逸熙",
      tag: "Clear Coordination",
      byId: "2D08",
      byName: "吳卓瑜",
      growth: ["Confidence", "Communication"],
      smooth: true,
      blocker: ""
    },
    {
      id: "pr-3",
      eventId: "ev-infoday-1120",
      eventName: "資訊日",
      nomineeId: "2D06",
      nomineeName: "劉盈瑩",
      tag: "Attentive Hospitality",
      byId: "5D10",
      byName: "楊瑋晴",
      growth: ["Problem Solving", "Communication"],
      smooth: true,
      blocker: ""
    }
  ];

  // v2.8 System-First CA Support Intake Data
  const INTAKE_STAFF_TOKEN = "2627";

  // Real HK Public & TMCSS 2026–2027 Term Holidays (YYYY-MM-DD)
  const SCHOOL_HOLIDAYS_2627 = [
    "2026-09-26", "2026-10-01", "2026-10-19",
    "2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25",
    "2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01",
    "2027-02-05", "2027-02-08", "2027-02-09", "2027-02-10", "2027-02-11", "2027-02-12", "2027-02-15",
    "2027-03-26", "2027-03-29", "2027-03-30", "2027-03-31",
    "2027-04-01", "2027-04-02", "2027-04-05", "2027-05-01", "2027-05-13", "2027-06-09", "2027-07-01"
  ];

  const TMCSS_VENUES = [
    "下禮堂",
    "禮堂",
    "主禮堂",
    "操場",
    "106 室",
    "演講廳",
    "學校大堂",
    "有蓋操場",
    "校門及地下大堂"
  ];

  const EVENT_PRESETS = [
    {
      id: "preset-assembly",
      labelKey: "presetAssembly",
      category: "早會頒獎",
      categoryTag: "assembly",
      track: "Standard",
      startTime: "07:45",
      endTime: "08:30",
      venue: "下禮堂",
      streams: ["mc", "bs"],
      docs: { script: true, awardees: true, guests: false }
    },
    {
      id: "preset-talk",
      labelKey: "presetTalk",
      category: "校內典禮",
      categoryTag: "ceremony",
      track: "Standard",
      startTime: "14:30",
      endTime: "16:00",
      venue: "禮堂",
      streams: ["mc", "rc"],
      docs: { script: true, awardees: false, guests: true }
    },
    {
      id: "preset-pta",
      labelKey: "presetPta",
      category: "家長活動",
      categoryTag: "parents",
      track: "Special",
      startTime: "18:30",
      endTime: "20:30",
      venue: "下禮堂",
      streams: ["mc", "bs", "rc"],
      docs: { script: false, awardees: false, guests: true }
    },
    {
      id: "preset-ceremony",
      labelKey: "presetCeremony",
      category: "校內典禮",
      categoryTag: "ceremony",
      track: "Special",
      startTime: "08:30",
      endTime: "12:30",
      venue: "禮堂",
      streams: ["mc", "bs", "rc"],
      docs: { script: true, awardees: true, guests: true }
    }
  ];

  const DEBRIEF_QUICK_CHIPS = [
    { id: "smooth", labelKey: "debriefSmooth", isSmooth: true, prefix: "" },
    { id: "signage", labelKey: "debriefChipSignage", isSmooth: false, prefix: "【場地指示牌】" },
    { id: "buffer", labelKey: "debriefChipBuffer", isSmooth: false, prefix: "【集合時間不足】" },
    { id: "script", labelKey: "debriefChipScript", isSmooth: false, prefix: "【講稿臨場改動】" },
    { id: "av", labelKey: "debriefChipAv", isSmooth: false, prefix: "【咪高峰／器材】" }
  ];

  const DEMO_NOTICE_SAMPLE = [
    "校內通告：科學科早會頒獎",
    "日期：17/12/2026",
    "時間：07:45–08:30",
    "地點：下禮堂",
    "內容：全校早會頒發初中科學專題獎項及證書，需司儀及後台支援，講稿及得獎名單已備妥。"
  ].join("\n");

  const DEMO_NOTICE_SAMPLE_EN = [
    "Subject: Science Morning Assembly Awards",
    "Date: 17/12/2026",
    "Time: 07:45–08:30",
    "Venue: Lower Hall",
    "Notes: Whole-school morning assembly for junior science awards and certificates. Need MC and backstage support; script and awardee list are ready."
  ].join("\n");

  const SEED_PENDING_REQUESTS = [
    {
      id: "REQ-1218",
      status: "PENDING",
      title: "英文科早會頒獎",
      titleEn: "English Morning Assembly Awards",
      category: "早會頒獎",
      categoryTag: "assembly",
      dateIso: "2026-12-18",
      startTime: "07:45",
      endTime: "08:30",
      venue: "下禮堂",
      track: "Standard",
      leadTimeTier: "standard",
      urgentReason: "",
      requestedStreams: ["mc", "bs"],
      docFlags: { script: true, awardees: true, guests: false },
      prepFlags: { draftScript: true, rehearsal: false },
      notes: "朗誦節及寫作比賽頒獎，共 2 輪約 12 位同學，講稿草稿已附連結。",
      notesEn: "Speech Festival and writing awards across 2 rounds (~12 students). Draft script link attached.",
      attachmentName: "1812_英文科早會頒獎通告.pdf",
      attachmentNameEn: "1812_English_Assembly_Notice.pdf",
      materials: [
        { id: "req-mat-1", title: "英文科得獎名單及講稿", url: "https://tmcss.sharepoint.com/sites/CA/Documents/2627/Eng_Award_1218.docx" }
      ],
      hostCode: "CYM",
      hostName: "陳耀明老師",
      hostNameEn: "Mr. Chan",
      hostTitle: "老師",
      isNewTeacher: true,
      submittedBy: "CYM",
      createdAt: "2026-12-06T09:15:00+08:00",
      resolvedBy: "",
      resolvedEventId: "",
      declineReason: ""
    },
    {
      id: "REQ-1208",
      status: "PENDING",
      title: "數學科賽前簡介會",
      titleEn: "Mathematics Competition Briefing",
      category: "校外比賽接待",
      categoryTag: "competition",
      dateIso: "2026-12-08",
      startTime: "15:30",
      endTime: "16:30",
      venue: "106 室",
      track: "Standard",
      leadTimeTier: "urgent",
      urgentReason: "schedule_change",
      requestedStreams: ["mc", "rc"],
      docFlags: { script: false, awardees: false, guests: true },
      prepFlags: { draftScript: false, rehearsal: false },
      notes: "原定下週簡介會因比賽日期提前而改期，需司儀開場及帶位接待約 60 位同學及嘉賓。",
      notesEn: "Rescheduled earlier due to competition date change. Need MC opening and reception for ~60 students and guests.",
      attachmentName: "",
      attachmentNameEn: "",
      materials: [],
      hostCode: "WKW2",
      hostName: "黃冠榮老師",
      hostNameEn: "Mr. Wong",
      hostTitle: "老師",
      isNewTeacher: false,
      submittedBy: "LFL",
      createdAt: "2026-12-06T10:40:00+08:00",
      resolvedBy: "",
      resolvedEventId: "",
      declineReason: ""
    }
  ];

  return {
    TEAMS,
    TEACHERS,
    MEMBERS,
    EVENTS,
    INITIAL_ISSUES,
    INITIAL_PRAISES,
    INTAKE_STAFF_TOKEN,
    SCHOOL_HOLIDAYS_2627,
    TMCSS_VENUES,
    EVENT_PRESETS,
    DEBRIEF_QUICK_CHIPS,
    DEMO_NOTICE_SAMPLE,
    DEMO_NOTICE_SAMPLE_EN,
    SEED_PENDING_REQUESTS
  };
})();

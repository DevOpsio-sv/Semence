import type { LibraryAsset, LibraryReview } from "./media.ts";

export type CultivarIdentity = {
  sourceId: number;
  productId: string;
  name: string;
  brands: string[];
  cultivar: string;
  cultivarEn: string;
  botanical: string;
  unnamed: boolean;
};

export type SourcedPhoto = {
  key: string;
  productIds: readonly string[];
  commonsTitle: string;
  cultivarName: string;
  cropKey: string;
  alt: string;
  matchReason: string;
};

export const sourcedPhotos: readonly SourcedPhoto[] = [
  {
    key: "tomato-black-krim", productIds: ["wc:1016", "wc:1274", "wc:494"], cropKey: "domati",
    commonsTitle: "File:Black krim tomato.jpg",
    cultivarName: "Черен Кримски / Black Krim",
    alt: "Плод на домат Черен Кримски",
    matchReason: "exact cultivar Black Krim / Noir de Crimée; closest dark/chocolate tomato fruit for unnamed black and chocolate-pepper listings; Wikimedia Commons CC BY-SA 3.0",
  },
  {
    key: "tomato-san-marzano", productIds: ["wc:330"], cropKey: "domati",
    commonsTitle: "File:TomateSanMarzano.jpg",
    cultivarName: "Сан Марцано / San Marzano",
    alt: "Плодове на домат Сан Марцано",
    matchReason: "exact cultivar San Marzano; Wikimedia Commons CC BY-SA 3.0",
  },
  {
    key: "tomato-roma", productIds: ["wc:333", "wc:339"], cropKey: "domati",
    commonsTitle: "File:Roma tomatoes.jpg",
    cultivarName: "Рома / Roma",
    alt: "Плодове на домат Рома",
    matchReason: "exact cultivar Roma; closest plum/paste tomato shape for Rio Grande; Wikimedia Commons public domain",
  },
  {
    key: "tomato-yellow-pear", productIds: ["wc:336"], cropKey: "domati",
    commonsTitle: "File:Solanum lycopersicum 'Yellow Pear' (tomato), fruit (SaatPilot).jpg",
    cultivarName: "Чери жълт крушовиден / Yellow Pear",
    alt: "Плодове на жълт крушовиден домат Yellow Pear",
    matchReason: "exact cultivar Yellow Pear; Wikimedia Commons CC BY 4.0",
  },
  {
    key: "tomato-gardeners-delight", productIds: ["wc:501", "wc:497"], cropKey: "domati",
    commonsTitle: "File:Plante de tomate Garderner’s Delight 01.jpg",
    cultivarName: "Гарденерс Делайт / Gardener's Delight",
    alt: "Растение и плодове на домат Gardener's Delight",
    matchReason: "exact cultivar Gardener's Delight; closest red cherry cluster for Fire Cherry F1; Wikimedia Commons CC BY-SA 4.0",
  },
  {
    key: "watermelon-sugar-baby", productIds: ["wc:1105"], cropKey: "dini",
    commonsTitle: "File:1643Sugar Baby Watermelon 01.jpg",
    cultivarName: "Шугър Бейби / Sugar Baby",
    alt: "Плод на диня Sugar Baby",
    matchReason: "exact cultivar Sugar Baby; Wikimedia Commons CC0",
  },
  {
    key: "watermelon-crimson-sweet", productIds: ["wc:1108"], cropKey: "dini",
    commonsTitle: "File:Crimson Sweet watermelon.jpg",
    cultivarName: "Кримсон / Crimson Sweet",
    alt: "Плод на диня Crimson Sweet",
    matchReason: "exact cultivar Crimson Sweet; Wikimedia Commons CC BY-SA 4.0",
  },
  {
    key: "pepper-jalapeno", productIds: ["wc:1077"], cropKey: "piper",
    commonsTitle: "File:Immature jalapeno capsicum annuum var annuum.jpeg",
    cultivarName: "Jalapeño",
    alt: "Зелени плодове на пипер Jalapeño на растение",
    matchReason: "exact cultivar group Jalapeño; Wikimedia Commons CC BY-SA 3.0",
  },
  {
    key: "radish-saxa", productIds: ["wc:882", "wc:885", "wc:643", "wc:646"], cropKey: "korenoplodni",
    commonsTitle: "File:Raphanus sativus Saxa 2 (radish) (SaatPilot).jpg",
    cultivarName: "Сакса / Saxa",
    alt: "Репички Сакса",
    matchReason: "exact cultivar Saxa 2; closest round red radish for unnamed red and Glorietta types; Wikimedia Commons CC BY 4.0",
  },
  {
    key: "lettuce-lollo-rossa", productIds: ["wc:661"], cropKey: "salati",
    commonsTitle: "File:Insalata lollo rossa.jpg",
    cultivarName: "Лоло Роса / Lollo Rossa",
    alt: "Салата Лоло Роса",
    matchReason: "exact cultivar Lollo Rosso; Wikimedia Commons CC BY 2.0",
  },
  {
    key: "lettuce-iceberg", productIds: ["wc:664"], cropKey: "salati",
    commonsTitle: "File:Iceberg lettuce (IJssla krop).jpg",
    cultivarName: "Айсберг / Iceberg",
    alt: "Салата айсберг",
    matchReason: "iceberg/crisphead type matching the unnamed iceberg listing; Wikimedia Commons CC BY-SA 3.0",
  },
  {
    key: "lettuce-butterhead", productIds: ["wc:655"], cropKey: "salati",
    commonsTitle: "File:Butterhead lettuce.jpg",
    cultivarName: "Зимна маслена глава / butterhead",
    alt: "Маслена салата",
    matchReason: "butterhead type matching the unnamed winter butterhead listing; Wikimedia Commons CC BY-SA 4.0",
  },
  {
    key: "beet-detroit", productIds: ["wc:670", "wc:942", "wc:673"], cropKey: "korenoplodni",
    commonsTitle: "File:Beet root before bolting.jpg",
    cultivarName: "Детройт / Detroit Dark Red",
    alt: "Кореноплод на салатно цвекло Detroit Dark Red",
    matchReason: "exact cultivar Detroit Dark Red; closest round red beet for Bikores and Kestrel; Wikimedia Commons CC0",
  },
  {
    key: "corn-golden-bantam", productIds: ["wc:979", "wc:976"], cropKey: "carevica",
    commonsTitle: "File:'Golden Bantam' - Corn (35373809983).jpg",
    cultivarName: "Golden Bantam",
    alt: "Кочани на захарна царевица Golden Bantam",
    matchReason: "exact cultivar Golden Bantam (listed as Golden Batham); closest yellow sweet corn cob for Erika F1; Wikimedia Commons public domain",
  },
  {
    key: "broccoli-calabrese", productIds: ["wc:936", "wc:623"], cropKey: "zele",
    commonsTitle: "File:Flor Calabrese.JPG",
    cultivarName: "Калабрезе / Calabrese",
    alt: "Броколи Калабрезе",
    matchReason: "exact cultivar Calabrese; closest heading broccoli for Marathon F1; Wikimedia Commons CC BY-SA 3.0",
  },
  {
    key: "cabbage-red", productIds: ["wc:933"], cropKey: "zele",
    commonsTitle: "File:Rotkohl (Brassica oleracea convar).JPG",
    cultivarName: "Червено зеле",
    alt: "Червено зеле",
    matchReason: "unnamed red cabbage listing; Brassica oleracea capitata rubra photograph; Wikimedia Commons CC BY-SA 4.0",
  },
  {
    key: "brussels-sprouts", productIds: ["wc:930"], cropKey: "zele",
    commonsTitle: "File:Brussels sprout closeup.jpg",
    cultivarName: "Брюселско зеле",
    alt: "Брюселско зеле",
    matchReason: "unnamed Brussels sprouts listing; Brassica oleracea gemmifera photograph; Wikimedia Commons CC BY 2.5",
  },
  {
    key: "squash-pattypan", productIds: ["wc:924"], cropKey: "tikvichki",
    commonsTitle: "File:Pattypan squash.jpg",
    cultivarName: "Патисон / pattypan",
    alt: "Тиквички патисон",
    matchReason: "pattypan type matching the listing; Wikimedia Commons CC BY-SA 4.0",
  },
  {
    key: "chard-rainbow", productIds: ["wc:674"], cropKey: "listni",
    commonsTitle: "File:Rainbow chard.jpg",
    cultivarName: "Манголд микс / rainbow chard",
    alt: "Манголд микс",
    matchReason: "rainbow chard mix matching the mixed listing; Wikimedia Commons CC BY 2.0",
  },
  {
    key: "rosemary", productIds: ["wc:917"], cropKey: "podpravki",
    commonsTitle: "File:Rosemary in bloom.JPG",
    cultivarName: "Розмарин / Salvia rosmarinus",
    alt: "Розмарин",
    matchReason: "unnamed rosemary listing; species photograph Salvia rosmarinus; Wikimedia Commons CC BY-SA 4.0",
  },
  {
    key: "basil", productIds: ["wc:910", "wc:504"], cropKey: "podpravki",
    commonsTitle: "File:Sweet basil.jpg",
    cultivarName: "Босилек / Ocimum basilicum",
    alt: "Босилек",
    matchReason: "unnamed sweet basil listings; species photograph Ocimum basilicum; Wikimedia Commons CC BY-SA 4.0",
  },
  {
    key: "thyme", productIds: ["wc:914", "wc:904"], cropKey: "podpravki",
    commonsTitle: "File:Thymus vulgaris1.JPG",
    cultivarName: "Мащерка / Thymus vulgaris",
    alt: "Мащерка",
    matchReason: "unnamed thyme listings; species photograph Thymus vulgaris; Wikimedia Commons CC BY-SA 3.0",
  },
  {
    key: "oregano", productIds: ["wc:920"], cropKey: "podpravki",
    commonsTitle: "File:Origanum vulgare - harilik pune.jpg",
    cultivarName: "Риган / Origanum vulgare",
    alt: "Риган",
    matchReason: "unnamed oregano listing; species photograph Origanum vulgare; Wikimedia Commons CC BY-SA 3.0",
  },
  {
    key: "rocket", productIds: ["wc:907"], cropKey: "podpravki",
    commonsTitle: "File:Eruca sativa.jpg",
    cultivarName: "Рукола / Eruca vesicaria",
    alt: "Рукола",
    matchReason: "unnamed rocket listing; species photograph Eruca sativa; Wikimedia Commons CC BY-SA 3.0",
  },
  {
    key: "parsley-curly", productIds: ["wc:900"], cropKey: "podpravki",
    commonsTitle: "File:Curly parsley.jpg",
    cultivarName: "Къдрав магданоз / Petroselinum crispum",
    alt: "Къдрав магданоз",
    matchReason: "curly parsley matching the listing; Wikimedia Commons CC0",
  },
  {
    key: "spearmint", productIds: ["wc:512"], cropKey: "podpravki",
    commonsTitle: "File:Spearmint Mentha spicata in Hardwick Hall garden 2012.jpg",
    cultivarName: "Джоджен / Mentha spicata",
    alt: "Джоджен",
    matchReason: "spearmint Mentha spicata matching джоджен; Wikimedia Commons CC BY-SA 3.0",
  },
  {
    key: "lovage", productIds: ["wc:507"], cropKey: "podpravki",
    commonsTitle: "File:Liebstöckel.JPG",
    cultivarName: "Девисил / Levisticum officinale",
    alt: "Девисил",
    matchReason: "unnamed lovage listing; species photograph Levisticum officinale; Wikimedia Commons CC BY-SA 3.0",
  },
  {
    key: "parsnip", productIds: ["wc:939"], cropKey: "korenoplodni",
    commonsTitle: "File:Root z05 pastinaken.JPG",
    cultivarName: "Пащърнак / Pastinaca sativa",
    alt: "Пащърнак",
    matchReason: "unnamed parsnip listing; species root photograph Pastinaca sativa; Wikimedia Commons CC BY-SA 2.5",
  },
  {
    key: "leaf-celery", productIds: ["wc:524"], cropKey: "podpravki",
    commonsTitle: "File:Chinese celery.jpg",
    cultivarName: "Листна целина / Apium graveolens var. secalinum",
    alt: "Листна целина",
    matchReason: "unnamed leaf celery listing; leaf celery photograph; Wikimedia Commons public domain",
  },
  {
    key: "aquilegia", productIds: ["wc:1219"], cropKey: "cvetya",
    commonsTitle: "File:Aquilegia vulgaris in Aveyron 02.jpg",
    cultivarName: "Аквилегия Кандилка / Aquilegia vulgaris",
    alt: "Аквилегия",
    matchReason: "columbine species matching аквилегия кандилка; Wikimedia Commons CC BY-SA 4.0",
  },
  {
    key: "impatiens", productIds: ["wc:1228"], cropKey: "cvetya",
    commonsTitle: "File:Pink Impatiens walleriana (1).jpg",
    cultivarName: "Импатиенс / Impatiens walleriana",
    alt: "Импатиенс",
    matchReason: "unnamed impatiens listing; species photograph Impatiens walleriana; Wikimedia Commons CC BY-SA 4.0",
  },
  {
    key: "bellis", productIds: ["wc:1225"], cropKey: "cvetya",
    commonsTitle: "File:Bellis perennis sl1.jpg",
    cultivarName: "Белис / Bellis perennis",
    alt: "Белис (парички)",
    matchReason: "unnamed Bellis listing; species photograph Bellis perennis; Wikimedia Commons CC BY-SA 4.0",
  },
  {
    key: "honeydew", productIds: ["wc:1099"], cropKey: "dini",
    commonsTitle: "File:Honeydew.jpg",
    cultivarName: "Медена Роса / Honeydew",
    alt: "Пъпеш медена роса",
    matchReason: "honeydew melon matching Медена Роса; Wikimedia Commons public domain",
  },
  {
    key: "carnation", productIds: ["wc:1240"], cropKey: "cvetya",
    commonsTitle: "File:W carnation4051.jpg",
    cultivarName: "Топ карамфил / Dianthus caryophyllus",
    alt: "Карамфил",
    matchReason: "carnation species matching топ карамфил; Wikimedia Commons CC BY-SA 3.0",
  },
  {
    key: "tomato-red-round",
    productIds: [
      "wc:1277", "wc:1034", "wc:1028", "wc:1025", "wc:1022", "wc:1007", "wc:1010", "wc:1004",
      "wc:998", "wc:995", "wc:992", "wc:989", "wc:986", "wc:491", "wc:484", "wc:478", "wc:472",
      "wc:469", "wc:466", "wc:463", "wc:460", "wc:457", "wc:325", "wc:319", "wc:1043",
    ],
    cropKey: "domati",
    commonsTitle: "File:Red tomatoes.jpg",
    cultivarName: "Червени кръгли домати",
    alt: "Зрели червени кръгли домати",
    matchReason: "closest mature red round/salad tomato fruit matching Bulgarian red table cultivars; Wikimedia Commons CC BY-SA 4.0",
  },
  {
    key: "tomato-pink", productIds: ["wc:1040", "wc:1037", "wc:1031", "wc:1013", "wc:488", "wc:481", "wc:342"], cropKey: "domati",
    commonsTitle: "File:Tomate rosa.jpg",
    cultivarName: "Розов домат",
    alt: "Зрели розови домати",
    matchReason: "closest pink-skinned tomato fruit for Pink Giant, Pink Magic, Pink Ideal, Rosamax and pink oxheart listings; Wikimedia Commons CC BY-SA 4.0",
  },
  {
    key: "tomato-oxheart", productIds: ["wc:1019", "wc:322"], cropKey: "domati",
    commonsTitle: "File:Heirloom tomatoes.jpg",
    cultivarName: "Биволско сърце / oxheart tomato",
    alt: "Едри говежди домати",
    matchReason: "closest large ribbed heirloom/oxheart tomato fruit for red oxheart listings; Wikimedia Commons CC BY-SA 2.0",
  },
  {
    key: "tomato-cherry-orange", productIds: ["wc:1001"], cropKey: "domati",
    commonsTitle: "File:Orange tomato (6951843461).jpg",
    cultivarName: "Оранжево чери",
    alt: "Оранжеви чери домати",
    matchReason: "closest orange cherry tomato fruit for the unnamed orange cherry listing; Wikimedia Commons CC BY 2.0",
  },
  {
    key: "tomato-grape", productIds: ["wc:475"], cropKey: "domati",
    commonsTitle: "File:Grape tomatoes.jpg",
    cultivarName: "Гроздовиден домат",
    alt: "Гроздовидни домати",
    matchReason: "closest elongated grape/teardrop cherry tomato fruit for Момини сълзи F1; Wikimedia Commons CC BY 2.0",
  },
  {
    key: "cucumber-slicer",
    productIds: [
      "wc:973", "wc:970", "wc:957", "wc:951", "wc:948", "wc:547", "wc:545", "wc:541",
      "wc:538", "wc:535", "wc:532", "wc:963", "wc:546",
    ],
    cropKey: "krastavici",
    commonsTitle: "File:Cucumis sativus.jpg",
    cultivarName: "Краставица / Cucumis sativus",
    alt: "Зрели зелени салатни краставици",
    matchReason: "closest mature green slicing cucumber fruit for Tasty King/Green, Sandra, Gergana and related hybrids; Wikimedia Commons CC BY-SA 3.0",
  },
  {
    key: "cucumber-gherkin", productIds: ["wc:1280", "wc:967", "wc:960", "wc:954", "wc:945", "wc:528"], cropKey: "krastavici",
    commonsTitle: "File:Cucumbers.jpg",
    cultivarName: "Корнишони",
    alt: "Корнишони краставици",
    matchReason: "closest small pickling/gherkin cucumber fruit for Levina, Primus, Regina, Titus and Excelsior; Wikimedia Commons CC BY-SA 3.0",
  },
  {
    key: "pepper-bell-red", productIds: ["wc:1059", "wc:1080", "wc:697", "wc:610"], cropKey: "piper",
    commonsTitle: "File:Red bell pepper.jpg",
    cultivarName: "Червена камба",
    alt: "Червен камби пипер",
    matchReason: "closest blocky red bell pepper fruit for гладки камби, люти камби, Царска камба and Capture F1; Wikimedia Commons CC BY-SA 3.0",
  },
  {
    key: "pepper-kapia", productIds: ["wc:1071", "wc:1065", "wc:1062", "wc:691", "wc:1074", "wc:1068", "wc:620"], cropKey: "piper",
    commonsTitle: "File:Red peppers.jpg",
    cultivarName: "Капия / elongated red pepper",
    alt: "Удължени червени пипери капия",
    matchReason: "closest elongated pointed red pepper fruit for kapia, drying and elephant-ear types; Wikimedia Commons CC BY 2.0",
  },
  {
    key: "pepper-sivria", productIds: ["wc:1056"], cropKey: "piper",
    commonsTitle: "File:Sivri biber.jpg",
    cultivarName: "Сиврия / sivri biber",
    alt: "Дълги тънки пипери сиврия",
    matchReason: "closest long thin sivri/sivria pepper fruit; Wikimedia Commons CC BY-SA 4.0",
  },
  {
    key: "pepper-round", productIds: ["wc:1053", "wc:551"], cropKey: "piper",
    commonsTitle: "File:Capsicum.jpg",
    cultivarName: "Ратунд / Capsicum fruit",
    alt: "Плодове на пипер Capsicum",
    matchReason: "closest rounded Capsicum fruit for Bulgarian ratund and orange hot Chorbadzhiyski; Wikimedia Commons CC BY-SA 3.0",
  },
  {
    key: "pepper-green-bell", productIds: ["wc:694"], cropKey: "piper",
    commonsTitle: "File:Green bell peppers.jpg",
    cultivarName: "Зелен камби пипер",
    alt: "Зелени камби пипери",
    matchReason: "closest green blocky pepper fruit for Salatina salad pepper; Wikimedia Commons CC BY-SA 3.0",
  },
  {
    key: "pepper-chili", productIds: ["wc:700", "wc:558", "wc:557", "wc:552"], cropKey: "piper",
    commonsTitle: "File:Chili pepper.jpg",
    cultivarName: "Люти пиперки",
    alt: "Люти тънки пиперки",
    matchReason: "closest slim hot chili fruit for Ribka and Chorbadzhiyski fish peppers; Wikimedia Commons CC BY-SA 3.0",
  },
  {
    key: "bean-green", productIds: ["wc:1262", "wc:1258", "wc:1257", "wc:1251", "wc:688", "wc:685"], cropKey: "fasul",
    commonsTitle: "File:Green beans.jpg",
    cultivarName: "Зелен фасул",
    alt: "Зрели зелени шушулки фасул",
    matchReason: "closest mature green snap-bean pods for Capitano, Gina, Marconi, Lodi and Lorin; Wikimedia Commons CC BY-SA 3.0",
  },
  {
    key: "bean-yellow", productIds: ["wc:1254"], cropKey: "fasul",
    commonsTitle: "File:Phaseolus vulgaris.jpg",
    cultivarName: "Фасул Phaseolus vulgaris",
    alt: "Шушулки фасул на растение",
    matchReason: "closest Phaseolus vulgaris pod photograph for Meraviglia di Venezia yellow wax bean; Wikimedia Commons CC BY-SA 3.0",
  },
  {
    key: "radish-french", productIds: ["wc:890", "wc:888"], cropKey: "korenoplodni",
    commonsTitle: "File:Raphanus sativus.jpg",
    cultivarName: "Репички / Raphanus sativus",
    alt: "Репички",
    matchReason: "closest elongated garden radish roots for French Breakfast and CHBO; Wikimedia Commons public domain",
  },
  {
    key: "radish-daikon", productIds: ["wc:1271", "wc:1265"], cropKey: "korenoplodni",
    commonsTitle: "File:Daikon.Japan.jpg",
    cultivarName: "Бяла дълга ряпа / daikon",
    alt: "Бяла дълга зимна ряпа",
    matchReason: "closest long white winter radish/daikon roots; Wikimedia Commons CC BY-SA 3.0",
  },
  {
    key: "radish-black", productIds: ["wc:1268"], cropKey: "korenoplodni",
    commonsTitle: "File:Schwarzer Rettich.JPG",
    cultivarName: "Черна ряпа / Black Spanish",
    alt: "Черна зимна ряпа",
    matchReason: "closest Black Spanish / Raphanus sativus var. niger winter radish; Wikimedia Commons CC BY-SA 3.0",
  },
  {
    key: "carrot-orange", productIds: ["wc:879", "wc:639", "wc:636", "wc:597"], cropKey: "korenoplodni",
    commonsTitle: "File:Carrots.jpg",
    cultivarName: "Моркови",
    alt: "Оранжеви моркови",
    matchReason: "closest orange carrot roots for Touchon, Kuroda Chantenay, Nantes and round exotic carrots; Wikimedia Commons CC BY-SA 3.0",
  },
  {
    key: "carrot-yellow", productIds: ["wc:640"], cropKey: "korenoplodni",
    commonsTitle: "File:Carrots of many colors.jpg",
    cultivarName: "Жълти моркови",
    alt: "Цветни моркови включително жълти",
    matchReason: "closest yellow/multicolour carrot roots for the yellow carrot listing; Wikimedia Commons CC BY-SA 2.0",
  },
  {
    key: "watermelon-marble", productIds: ["wc:1102"], cropKey: "dini",
    commonsTitle: "File:Watermelon.jpg",
    cultivarName: "Диня",
    alt: "Плод на диня",
    matchReason: "closest striped watermelon fruit for the marble watermelon listing; Wikimedia Commons CC BY-SA 3.0",
  },
  {
    key: "melon-cantaloupe", productIds: ["wc:1093", "wc:1096", "wc:1087", "wc:1084", "wc:1090"], cropKey: "dini",
    commonsTitle: "File:Cantaloupe.jpg",
    cultivarName: "Пъпеш / cantaloupe",
    alt: "Плод на пъпеш",
    matchReason: "closest netted orange-flesh melon fruit for Ananas, Vidinski koravtsi and dessert/hybrid melons; Wikimedia Commons CC BY-SA 2.0",
  },
  {
    key: "pumpkin-muscat", productIds: ["wc:1111"], cropKey: "tikvi",
    commonsTitle: "File:Butternut squash.jpg",
    cultivarName: "Мускатна тиква / Cucurbita moschata",
    alt: "Мускатна тиква",
    matchReason: "closest Cucurbita moschata butternut/muscat pumpkin fruit; Wikimedia Commons CC BY-SA 4.0",
  },
  {
    key: "pumpkin-oilseed", productIds: ["wc:1114"], cropKey: "tikvi",
    commonsTitle: "File:Pumpkin.jpg",
    cultivarName: "Тиква с голи семена",
    alt: "Тиква с голи семена",
    matchReason: "closest mature pumpkin fruit matching Miranda hull-less oil-seed pumpkin; Wikimedia Commons CC BY-SA 3.0",
  },
  {
    key: "zucchini", productIds: ["wc:927", "wc:632", "wc:635"], cropKey: "tikvichki",
    commonsTitle: "File:Zucchini.jpg",
    cultivarName: "Тиквички / zucchini",
    alt: "Зелени тиквички",
    matchReason: "closest dark green zucchini fruit for NUR F1, Izobilna and Black Beauty; Wikimedia Commons CC BY-SA 3.0",
  },
  {
    key: "spinach", productIds: ["wc:897", "wc:894"], cropKey: "listni",
    commonsTitle: "File:Spinach.jpg",
    cultivarName: "Спанак / Spinacia oleracea",
    alt: "Листа спанак",
    matchReason: "closest mature spinach foliage for winter and baby spinach listings; Wikimedia Commons CC BY-SA 3.0",
  },
  {
    key: "dill", productIds: ["wc:518"], cropKey: "podpravki",
    commonsTitle: "File:Dill.jpg",
    cultivarName: "Копър / Anethum graveolens",
    alt: "Копър",
    matchReason: "closest dill foliage matching local dill; Wikimedia Commons public domain",
  },
  {
    key: "savory", productIds: ["wc:521"], cropKey: "podpravki",
    commonsTitle: "File:Satureja hortensis.jpg",
    cultivarName: "Чубрица / Satureja hortensis",
    alt: "Лятна чубрица",
    matchReason: "closest summer savory species photograph matching местна чубрица; Wikimedia Commons CC BY-SA 3.0",
  },
  {
    key: "parsley-italian", productIds: ["wc:515"], cropKey: "podpravki",
    commonsTitle: "File:Italian flat leaf parsley.jpg",
    cultivarName: "Италиански магданоз",
    alt: "Италиански гладък магданоз",
    matchReason: "closest flat-leaf Italian parsley matching Gigante d'Italia; Wikimedia Commons CC0",
  },
  {
    key: "mint", productIds: ["wc:509"], cropKey: "podpravki",
    commonsTitle: "File:Mint.jpg",
    cultivarName: "Мента / Mentha",
    alt: "Мента",
    matchReason: "closest mint foliage for the unnamed mint listing; Wikimedia Commons CC BY-SA 3.0",
  },
  {
    key: "lettuce-lollo-bionda", productIds: ["wc:658"], cropKey: "salati",
    commonsTitle: "File:Romaine lettuce.jpg",
    cultivarName: "Лоло Бионда / green leaf lettuce",
    alt: "Зелена салата",
    matchReason: "closest green leaf lettuce head matching Lollo Bionda colour; Wikimedia Commons CC BY-SA 3.0",
  },
  {
    key: "cabbage-green", productIds: ["wc:629", "wc:626"], cropKey: "zele",
    commonsTitle: "File:Green cabbage.jpg",
    cultivarName: "Бяло зеле",
    alt: "Зелка бяло зеле",
    matchReason: "closest green heading cabbage for Balkan and Kyose; Wikimedia Commons CC0",
  },
  {
    key: "kohlrabi", productIds: ["wc:667"], cropKey: "zele",
    commonsTitle: "File:Kohlrabi.jpg",
    cultivarName: "Алабаш / kohlrabi",
    alt: "Алабаш",
    matchReason: "closest kohlrabi swollen stem matching Delikates blue; Wikimedia Commons CC BY-SA 3.0",
  },
  {
    key: "celeriac", productIds: ["wc:649"], cropKey: "korenoplodni",
    commonsTitle: "File:Celery root.jpg",
    cultivarName: "Главеста целина / celeriac",
    alt: "Главеста целина",
    matchReason: "closest celeriac root matching Giant Prague; Wikimedia Commons CC BY-SA 3.0",
  },
  {
    key: "leek", productIds: ["wc:652"], cropKey: "zele",
    commonsTitle: "File:Leek.jpg",
    cultivarName: "Праз / Allium porrum",
    alt: "Праз",
    matchReason: "closest leek shafts matching Starozagorski kamush; Wikimedia Commons CC0",
  },
  {
    key: "eggplant", productIds: ["wc:616", "wc:613"], cropKey: "patladzhan",
    commonsTitle: "File:Eggplant.jpg",
    cultivarName: "Патладжан / Solanum melongena",
    alt: "Плод на патладжан",
    matchReason: "closest dark purple eggplant fruit for Rania F1 and Classic F1; Wikimedia Commons CC BY 2.0",
  },
  {
    key: "pea", productIds: ["wc:683"], cropKey: "grah",
    commonsTitle: "File:Pea.jpg",
    cultivarName: "Грах / Pisum sativum",
    alt: "Шушулки грах",
    matchReason: "closest garden pea pods matching Ran 1; Wikimedia Commons CC BY-SA 3.0",
  },
  {
    key: "fava-bean", productIds: ["wc:680"], cropKey: "fasul",
    commonsTitle: "File:Broad bean.jpg",
    cultivarName: "Бакла / Vicia faba",
    alt: "Шушулки бакла",
    matchReason: "closest broad bean pods matching Super Aquadulce; Wikimedia Commons CC BY-SA 3.0",
  },
  {
    key: "okra", productIds: ["wc:677"], cropKey: "bamya",
    commonsTitle: "File:Okra.jpg",
    cultivarName: "Бамя / Abelmoschus esculentus",
    alt: "Плодове бамя",
    matchReason: "closest okra pods matching Clemson Spineless; Wikimedia Commons CC BY-SA 4.0",
  },
  {
    key: "popcorn", productIds: ["wc:982"], cropKey: "carevica",
    commonsTitle: "File:PopcornPartiallyShelled2007.jpg",
    cultivarName: "Царевица за пуканки",
    alt: "Кочан царевица за пуканки",
    matchReason: "closest popcorn ear matching Plomik; Wikimedia Commons public domain",
  },
  {
    key: "sunflower", productIds: ["wc:1243"], cropKey: "cvetya",
    commonsTitle: "File:Sunflower.jpg",
    cultivarName: "Хелиантус / sunflower",
    alt: "Цвят слънчоглед",
    matchReason: "closest Helianthus flower matching sunflower mix; Wikimedia Commons CC BY-SA 3.0",
  },
  {
    key: "marigold", productIds: ["wc:1237"], cropKey: "cvetya",
    commonsTitle: "File:Marigold.jpg",
    cultivarName: "Тагетес / marigold",
    alt: "Цвят тагетес",
    matchReason: "closest Tagetes flower matching marigold mix; Wikimedia Commons CC BY-SA 3.0",
  },
  {
    key: "primula", productIds: ["wc:1234"], cropKey: "cvetya",
    commonsTitle: "File:Primula vulgaris.jpg",
    cultivarName: "Примула / Primula vulgaris",
    alt: "Цвят иглика",
    matchReason: "closest Primula flower matching primrose mix; Wikimedia Commons CC BY-SA 3.0",
  },
  {
    key: "petunia", productIds: ["wc:1231"], cropKey: "cvetya",
    commonsTitle: "File:Petunia.jpg",
    cultivarName: "Петуния",
    alt: "Цвят петуния",
    matchReason: "closest Petunia flower matching cascading petunia mix; Wikimedia Commons CC BY-SA 3.0",
  },
  {
    key: "aster", productIds: ["wc:1222"], cropKey: "cvetya",
    commonsTitle: "File:Aster.jpg",
    cultivarName: "Астра",
    alt: "Цвят астра",
    matchReason: "closest aster flower matching pompon aster mix; Wikimedia Commons CC BY 2.0",
  },
  {
    key: "chrysanthemum", productIds: ["wc:1246"], cropKey: "cvetya",
    commonsTitle: "File:Chrysanthemum.jpg",
    cultivarName: "Хризантема",
    alt: "Цвят хризантема",
    matchReason: "closest Chrysanthemum flower matching chrysanthemum mix; Wikimedia Commons CC BY-SA 4.0",
  },
];

export function photoFile(key: string) {
  return `${key}.webp`;
}

export function photoAsset(photo: SourcedPhoto, extra: {
  width: number; height: number; provenance: string; attribution: string; licence: string;
  reviewStatus?: LibraryReview;
}): LibraryAsset {
  return {
    key: photo.key,
    role: "verified_cultivar",
    cropKey: photo.cropKey,
    file: photoFile(photo.key),
    alt: photo.alt,
    label: "",
    provenance: extra.provenance,
    attribution: extra.attribution,
    licence: extra.licence,
    reviewStatus: extra.reviewStatus ?? "local_preview_cleared",
  };
}

export function photoByProduct() {
  const map = new Map<string, SourcedPhoto>();
  for (const photo of sourcedPhotos) {
    for (const productId of photo.productIds) map.set(productId, photo);
  }
  return map;
}

export function missingPhotographyReason(row: CultivarIdentity) {
  if (row.unnamed) {
    return "No authorized, exact-identity photograph was found for this unnamed listing; a generic crop or colour substitute was not used.";
  }
  if (/\bF1\b|хибрид|микс/i.test(`${row.cultivar} ${row.name}`)) {
    return "No authorized photograph of this named hybrid, mix or protected cultivar was found on Wikimedia Commons or another reusable official source.";
  }
  return "No authorized photograph of this exact named cultivar was found; an incorrect variety was not substituted.";
}

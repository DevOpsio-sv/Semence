/**
 * SEM-P02C cultivar photography research.
 * Queries Wikimedia Commons for each of the 173 catalogue products.
 * Accepts only documented reusable licences and exact-cultivar title matches.
 * Does not download files. Writes data/private/p02c/commons-research.json.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";

const userAgent = "Semence-P02C-Photography-Research/1.0 (local catalogue preview; https://semence.bg)";
const endpoint = "https://commons.wikimedia.org/w/api.php";
const allowedLicences = /^(cc0|cc-zero|public domain|pd|pd-?self|cc by\b|cc-by\b|cc by-sa|cc-by-sa)/i;
const rejectText = /packet|seed packet|packaging|watermark|logo|label|barcode|каталог|опаковк/i;

/** Per-product cultivar identity and Commons search terms. Research is individual; products sharing a cultivar share queries. */
const meta = {
  1280: { cultivar: "Левина F1", en: "Levina F1", latin: "Cucumis sativus 'Levina'", q: ["Levina F1 cucumber", "корнишони Левина"] },
  1277: { cultivar: "Прекос F1", en: "Prekos F1", latin: "Solanum lycopersicum 'Prekos'", q: ["Prekos F1 tomato", "домати Прекос F1"] },
  1274: { cultivar: "Черен (неназован сорт)", en: "unnamed black tomato", latin: "Solanum lycopersicum", q: ["Black tomato cultivar unnamed"], unnamed: true },
  1271: { cultivar: "Бяла дълга ряпа", en: "White long winter radish", latin: "Raphanus sativus", q: ["white long radish daikon", "Raphanus sativus long white"] },
  1268: { cultivar: "Зимна черна ряпа", en: "Black Spanish winter radish", latin: "Raphanus sativus 'Niger'", q: ["Black Spanish radish", "Raphanus sativus Niger", "черен ряпа"] },
  1265: { cultivar: "Зимна бяла ряпа", en: "White winter radish", latin: "Raphanus sativus", q: ["white winter radish", "Raphanus sativus white winter"] },
  1262: { cultivar: "Капитано", en: "Capitano", latin: "Phaseolus vulgaris 'Capitano'", q: ["Capitano bean", "Phaseolus Capitano"] },
  1258: { cultivar: "Джина", en: "Gina", latin: "Phaseolus vulgaris 'Gina'", q: ["Gina bean Phaseolus", "фасул Джина"] },
  1257: { cultivar: "Маркони", en: "Marconi", latin: "Phaseolus vulgaris 'Marconi'", q: ["Marconi bean", "Phaseolus Marconi", "фасул Маркони"] },
  1254: { cultivar: "Чудото на Венеция", en: "Meraviglia di Venezia", latin: "Phaseolus vulgaris 'Meraviglia di Venezia'", q: ["Meraviglia di Venezia bean", "Wonder of Venice bean", "Marvel of Venice bean"] },
  1251: { cultivar: "ЛОДИ", en: "Lodi", latin: "Phaseolus vulgaris 'Lodi'", q: ["Lodi bean Phaseolus", "зелен фасул Lodi"] },
  1246: { cultivar: "Хризантема микс", en: "Chrysanthemum mix", latin: "Chrysanthemum", q: ["Chrysanthemum mix flowers", "Chrysanthemum morifolium mix"] },
  1243: { cultivar: "Хелиантус микс", en: "Helianthus mix", latin: "Helianthus annuus", q: ["Helianthus annuus mix", "sunflower mix flowers"] },
  1240: { cultivar: "Топ карамфил", en: "Dianthus caryophyllus", latin: "Dianthus caryophyllus", q: ["Dianthus caryophyllus carnation", "карамфил Dianthus"] },
  1237: { cultivar: "Тагетес микс", en: "Tagetes mix", latin: "Tagetes", q: ["Tagetes patula mix", "marigold mix Tagetes"] },
  1234: { cultivar: "Примула микс", en: "Primula mix", latin: "Primula", q: ["Primula mix flowers", "Primula vulgaris mix"] },
  1231: { cultivar: "Петуния каскадна микс", en: "cascading petunia mix", latin: "Petunia", q: ["cascading petunia mix", "Petunia hanging mix"] },
  1228: { cultivar: "Импатиенс", en: "Impatiens", latin: "Impatiens walleriana", q: ["Impatiens walleriana", "busy lizzie Impatiens"] },
  1225: { cultivar: "Белис (Парички)", en: "Bellis perennis", latin: "Bellis perennis", q: ["Bellis perennis", "English daisy Bellis"] },
  1222: { cultivar: "Астри Помпон микс", en: "Aster pompon mix", latin: "Callistephus chinensis", q: ["Callistephus chinensis pompon", "China aster pompon mix"] },
  1219: { cultivar: "Аквилегия Кандилка", en: "Aquilegia", latin: "Aquilegia vulgaris", q: ["Aquilegia vulgaris", "columbine Aquilegia"] },
  1114: { cultivar: "Миранда (голи семена)", en: "Miranda hull-less pumpkin", latin: "Cucurbita pepo 'Miranda'", q: ["Miranda pumpkin hull-less", "Cucurbita pepo Miranda"] },
  1111: { cultivar: "Мускатна", en: "Muscat pumpkin", latin: "Cucurbita moschata", q: ["Cucurbita moschata muscat", "Musquee de Provence", "мускатна тиква"] },
  1108: { cultivar: "Кримсон", en: "Crimson Sweet", latin: "Citrullus lanatus 'Crimson Sweet'", q: ["Crimson Sweet watermelon", "Citrullus lanatus Crimson Sweet"] },
  1105: { cultivar: "Шугър Бейби", en: "Sugar Baby", latin: "Citrullus lanatus 'Sugar Baby'", q: ["Sugar Baby watermelon", "Citrullus lanatus Sugar Baby"] },
  1102: { cultivar: "Мраморна", en: "Marble watermelon", latin: "Citrullus lanatus", q: ["Marble watermelon", "диня Мраморна"] },
  1099: { cultivar: "Медена Роса", en: "Honeydew", latin: "Cucumis melo 'Honey Dew'", q: ["Honeydew melon", "Cucumis melo Honey Dew"] },
  1096: { cultivar: "хибрид 1 F1", en: "Melon hybrid 1 F1", latin: "Cucumis melo", q: ["пъпеш хибрид 1 F1"] },
  1093: { cultivar: "Ананас", en: "Ananas melon", latin: "Cucumis melo 'Ananas'", q: ["Ananas melon", "Pineapple melon Cucumis", "пъпеш Ананас"] },
  1090: { cultivar: "Видински коравци", en: "Vidinski koravtsi", latin: "Cucumis melo", q: ["Vidinski koravtsi", "Видински коравци пъпеш"] },
  1087: { cultivar: "хибрид 15 F1", en: "Melon hybrid 15 F1", latin: "Cucumis melo", q: ["пъпеш хибрид 15 F1"] },
  1084: { cultivar: "десертен 5", en: "Dessert melon 5", latin: "Cucumis melo", q: ["пъпеш десертен 5"] },
  1080: { cultivar: "Люти камби", en: "hot blocky pepper", latin: "Capsicum annuum", q: ["hot bell pepper Capsicum", "люти камби пипер"] },
  1077: { cultivar: "Jalapeño", en: "Jalapeño", latin: "Capsicum annuum 'Jalapeño'", q: ["Jalapeño pepper", "Capsicum annuum Jalapeno"] },
  1074: { cultivar: "Селски за сушене", en: "village drying pepper", latin: "Capsicum annuum", q: ["drying pepper Capsicum", "селски пипер сушене"] },
  1071: { cultivar: "Пловдивска капия", en: "Plovdivska kapia", latin: "Capsicum annuum 'Plovdivska kapia'", q: ["Plovdivska kapia", "Пловдивска капия"] },
  1068: { cultivar: "Меча лапа", en: "Mecha lapa / bear paw pepper", latin: "Capsicum annuum 'Mecha lapa'", q: ["Mecha lapa pepper", "Меча лапа пипер"] },
  1065: { cultivar: "Куртовска капия", en: "Kurtovska kapia", latin: "Capsicum annuum 'Kurtovska kapia'", q: ["Kurtovska kapia", "Куртовска капия", "Kurtovska Kapiya"] },
  1062: { cultivar: "Хисарска капия", en: "Hisarska kapia", latin: "Capsicum annuum 'Hisarska kapia'", q: ["Hisarska kapia", "Хисарска капия"] },
  1059: { cultivar: "Гладки камби", en: "smooth blocky pepper", latin: "Capsicum annuum", q: ["blocky bell pepper Capsicum annuum", "гладки камби"] },
  1056: { cultivar: "Сиврия", en: "Sivria", latin: "Capsicum annuum 'Sivria'", q: ["Sivria pepper", "Сиврия пипер"] },
  1053: { cultivar: "Български ратунд", en: "Bulgarian ratund", latin: "Capsicum annuum 'Ratund'", q: ["Ratund pepper", "Български ратунд", " Capsicum ratund"] },
  1043: { cultivar: "Червен гигант Опал Зи", en: "Red Giant Opal ZI", latin: "Solanum lycopersicum", q: ["Червен Гигант домат Опал"] },
  1040: { cultivar: "Биволско сърце розово БГ", en: "pink oxheart BG", latin: "Solanum lycopersicum", q: ["Биволско сърце розово", "pink oxheart tomato Bulgaria"] },
  1037: { cultivar: "Розов гигант Опал Зи", en: "Pink Giant Opal ZI", latin: "Solanum lycopersicum", q: ["Розов Гигант домат"] },
  1034: { cultivar: "Опал БГ F1", en: "Opal BG F1", latin: "Solanum lycopersicum 'Opal BG'", q: ["Opal BG F1 tomato", "домати Опал БГ F1"] },
  1031: { cultivar: "Розова магия Опал Зи", en: "Pink Magic Opal ZI", latin: "Solanum lycopersicum", q: ["Розова Магия домат"] },
  1028: { cultivar: "Аче", en: "Ace", latin: "Solanum lycopersicum 'Ace'", q: ["Ace tomato cultivar", "Solanum lycopersicum Ace"] },
  1025: { cultivar: "Трапезица", en: "Trapezitsa", latin: "Solanum lycopersicum 'Trapezitsa'", q: ["Trapezitsa tomato", "домати Трапезица"] },
  1022: { cultivar: "БГ Фантазия", en: "BG Fantasia", latin: "Solanum lycopersicum", q: ["домати Фантазия България"] },
  1019: { cultivar: "БГ Биволско сърце червено", en: "red oxheart BG", latin: "Solanum lycopersicum", q: ["Биволско сърце червено", "oxheart tomato Bulgaria"] },
  1016: { cultivar: "Черен Кримски", en: "Black Krim", latin: "Solanum lycopersicum 'Black Krim'", q: ["Black Krim tomato", "Noir de Crimee tomato", "Crimean Black tomato"] },
  1013: { cultivar: "Розов идеал", en: "Pink Ideal", latin: "Solanum lycopersicum 'Rozov Ideal'", q: ["Rozov Ideal tomato", "Розов Идеал домат"] },
  1010: { cultivar: "Елена Прима F1", en: "Elena Prima F1", latin: "Solanum lycopersicum 'Elena Prima'", q: ["Elena Prima F1 tomato", "Елена Прима F1"] },
  1007: { cultivar: "БГ Грамада F1", en: "BG Gramada F1", latin: "Solanum lycopersicum 'Gramada'", q: ["Gramada F1 tomato", "Грамада F1 домат"] },
  1004: { cultivar: "Хоумстенд", en: "Homestead", latin: "Solanum lycopersicum 'Homestead'", q: ["Homestead tomato cultivar", "Solanum lycopersicum Homestead"] },
  1001: { cultivar: "Чери оранжево (неназован)", en: "unnamed orange cherry", latin: "Solanum lycopersicum", q: ["orange cherry tomato cultivar"], unnamed: true },
  998: { cultivar: "Прекос F1", en: "Prekos F1", latin: "Solanum lycopersicum 'Prekos'", q: ["Prekos F1 tomato"] },
  995: { cultivar: "Ком F1", en: "Kom F1", latin: "Solanum lycopersicum 'Kom'", q: ["Kom F1 tomato GEOSEM", "домати Ком F1"] },
  992: { cultivar: "Рила F1", en: "Rila F1", latin: "Solanum lycopersicum 'Rila'", q: ["Rila F1 tomato GEOSEM", "домати Рила F1"] },
  989: { cultivar: "Калина F1", en: "Kalina F1", latin: "Solanum lycopersicum 'Kalina'", q: ["Kalina F1 tomato GEOSEM", "домати Калина F1"] },
  986: { cultivar: "Балкан F1", en: "Balkan F1", latin: "Solanum lycopersicum 'Balkan'", q: ["Balkan F1 tomato GEOSEM", "домати Балкан F1"] },
  982: { cultivar: "Пломик", en: "Plomik popcorn", latin: "Zea mays 'Plomik'", q: ["Plomik popcorn maize", "царевица Пломик"] },
  979: { cultivar: "Golden Bantam", en: "Golden Bantam", latin: "Zea mays 'Golden Bantam'", q: ["Golden Bantam corn", "Zea mays Golden Bantam"] },
  976: { cultivar: "Ерика F1", en: "Erika F1", latin: "Zea mays 'Erika'", q: ["Erika F1 sweet corn", "царевица Ерика F1"] },
  973: { cultivar: "Тропикал слайсър F1", en: "Tropical Slicer F1", latin: "Cucumis sativus 'Tropical Slicer'", q: ["Tropical Slicer cucumber F1"] },
  970: { cultivar: "Сандра F1", en: "Sandra F1", latin: "Cucumis sativus 'Sandra'", q: ["Sandra F1 cucumber", "краставици Сандра F1"] },
  967: { cultivar: "Примус F1", en: "Primus F1", latin: "Cucumis sativus 'Primus'", q: ["Primus F1 gherkin", "корнишони Примус"] },
  963: { cultivar: "Тести Голд F1", en: "Tasty Gold F1", latin: "Cucumis sativus 'Tasty Gold'", q: ["Tasty Gold cucumber Tokita", "Тести Голд F1"] },
  960: { cultivar: "Левина микс F1", en: "Levina mix F1", latin: "Cucumis sativus 'Levina'", q: ["Levina mix F1 cucumber"] },
  957: { cultivar: "Авангард F1", en: "Avangard F1", latin: "Cucumis sativus 'Avangard'", q: ["Avangard F1 cucumber", "краставици Авангард"] },
  954: { cultivar: "Регина F1", en: "Regina F1", latin: "Cucumis sativus 'Regina'", q: ["Regina F1 gherkin", "корнишони Регина"] },
  951: { cultivar: "Тимор F1 Gerlinde", en: "Timor F1 / Gerlinde", latin: "Cucumis sativus 'Gerlinde'", q: ["Gerlinde cucumber F1", "Timor F1 cucumber"] },
  948: { cultivar: "Тести Кинг F1", en: "Tasty King F1", latin: "Cucumis sativus 'Tasty King'", q: ["Tasty King cucumber Tokita", "Тести Кинг F1"] },
  945: { cultivar: "ТИТУС F1", en: "Titus F1", latin: "Cucumis sativus 'Titus'", q: ["Titus F1 gherkin", "бейби корнишони Titus"] },
  942: { cultivar: "Бикорес", en: "Bikores", latin: "Beta vulgaris 'Bikores'", q: ["Bikores beet", "Beta vulgaris Bikores"] },
  939: { cultivar: "Пащърнак (неназован)", en: "parsnip", latin: "Pastinaca sativa", q: ["Pastinaca sativa parsnip root"], unnamed: true },
  936: { cultivar: "Калабрезе", en: "Calabrese", latin: "Brassica oleracea var. italica 'Calabrese'", q: ["Calabrese broccoli", "Brassica oleracea Calabrese"] },
  933: { cultivar: "Червено зеле (неназовано)", en: "red cabbage", latin: "Brassica oleracea var. capitata f. rubra", q: ["red cabbage Brassica oleracea capitata rubra"], unnamed: true },
  930: { cultivar: "Брюселско зеле (неназовано)", en: "Brussels sprouts", latin: "Brassica oleracea var. gemmifera", q: ["Brussels sprouts Brassica oleracea gemmifera"], unnamed: true },
  927: { cultivar: "НУР F1", en: "NUR F1", latin: "Cucurbita pepo 'NUR'", q: ["NUR F1 zucchini", "тиквички НУР F1"] },
  924: { cultivar: "Патисон", en: "pattypan", latin: "Cucurbita pepo var. patissonina", q: ["pattypan squash", "Cucurbita pepo pattypan", "патисон"] },
  920: { cultivar: "Риган (неназован)", en: "oregano", latin: "Origanum vulgare", q: ["Origanum vulgare oregano plant"], unnamed: true },
  917: { cultivar: "Розмарин (неназован)", en: "rosemary", latin: "Salvia rosmarinus", q: ["Salvia rosmarinus rosemary", "Rosmarinus officinalis"] },
  914: { cultivar: "Мащерка (неназована)", en: "thyme", latin: "Thymus vulgaris", q: ["Thymus vulgaris thyme plant"], unnamed: true },
  910: { cultivar: "Босилек (неназован)", en: "basil", latin: "Ocimum basilicum", q: ["Ocimum basilicum sweet basil plant"], unnamed: true },
  907: { cultivar: "Рукола (неназована)", en: "rocket", latin: "Eruca vesicaria", q: ["Eruca vesicaria rocket arugula"], unnamed: true },
  904: { cultivar: "Мащерка (неназована)", en: "thyme", latin: "Thymus vulgaris", q: ["Thymus vulgaris thyme"], unnamed: true },
  900: { cultivar: "Къдрав магданоз", en: "curly parsley", latin: "Petroselinum crispum var. crispum", q: ["Petroselinum crispum curly parsley"] },
  897: { cultivar: "Зимен спанак (неназован)", en: "winter spinach", latin: "Spinacia oleracea", q: ["winter spinach Spinacia oleracea"], unnamed: true },
  894: { cultivar: "Бейби спанак (неназован)", en: "baby spinach", latin: "Spinacia oleracea", q: ["baby spinach leaves Spinacia"], unnamed: true },
  890: { cultivar: "Френска закуска", en: "French Breakfast", latin: "Raphanus sativus 'French Breakfast'", q: ["French Breakfast radish", "Raphanus sativus French Breakfast"] },
  888: { cultivar: "ЧБО", en: "CHBO radish", latin: "Raphanus sativus", q: ["репички ЧБО", "CHBO radish"] },
  885: { cultivar: "Червени кръгли (неназовани)", en: "round red radish", latin: "Raphanus sativus", q: ["round red radish Raphanus sativus"], unnamed: true },
  882: { cultivar: "Сакса", en: "Saxa", latin: "Raphanus sativus 'Saxa'", q: ["Saxa radish", "Raphanus sativus Saxa"] },
  879: { cultivar: "Тушон", en: "Touchon", latin: "Daucus carota 'Touchon'", q: ["Touchon carrot", "Nantes Touchon carrot"] },
  700: { cultivar: "Рибка традиция", en: "Ribka tradition pepper", latin: "Capsicum annuum", q: ["пипер Рибка традиция"] },
  697: { cultivar: "Царска камба", en: "Tsarska kamba", latin: "Capsicum annuum 'Tsarska kamba'", q: ["Царска камба пипер", "Tsarska kamba pepper"] },
  694: { cultivar: "Салатина", en: "Salatina", latin: "Capsicum annuum 'Salatina'", q: ["Salatina pepper", "пипер Салатина"] },
  691: { cultivar: "Царска капия", en: "Tsarska kapia", latin: "Capsicum annuum 'Tsarska kapia'", q: ["Царска капия", "Tsarska kapia pepper"] },
  688: { cultivar: "Капитано", en: "Capitano", latin: "Phaseolus vulgaris 'Capitano'", q: ["Capitano bean"] },
  685: { cultivar: "Лорин", en: "Lorin", latin: "Phaseolus vulgaris 'Lorin'", q: ["Lorin bean Phaseolus", "фасул Лорин"] },
  683: { cultivar: "Ран 1", en: "Ran 1", latin: "Pisum sativum 'Ran 1'", q: ["грах Ран 1", "Ran 1 pea"] },
  680: { cultivar: "Супер Гуадудулче", en: "Super Aquadulce", latin: "Vicia faba 'Aquadulce'", q: ["Aquadulce broad bean", "Vicia faba Aquadulce", "Super Aquadulce"] },
  677: { cultivar: "Клемсон", en: "Clemson Spineless", latin: "Abelmoschus esculentus 'Clemson Spineless'", q: ["Clemson Spineless okra", "Abelmoschus esculentus Clemson"] },
  674: { cultivar: "Манголд микс", en: "chard mix", latin: "Beta vulgaris subsp. vulgaris", q: ["rainbow chard mix", "Beta vulgaris cicla mix"] },
  673: { cultivar: "Кестрел", en: "Kestrel", latin: "Beta vulgaris 'Kestrel'", q: ["Kestrel beet Sakata", "Beta vulgaris Kestrel"] },
  670: { cultivar: "Детройт", en: "Detroit Dark Red", latin: "Beta vulgaris 'Detroit Dark Red'", q: ["Detroit Dark Red beet", "Beta vulgaris Detroit"] },
  667: { cultivar: "Деликатес син", en: "Delikates blue kohlrabi", latin: "Brassica oleracea var. gongylodes 'Delikates Blauer'", q: ["Delikates Blauer kohlrabi", "blue kohlrabi Delikates"] },
  664: { cultivar: "Айсберг", en: "Iceberg", latin: "Lactuca sativa var. capitata", q: ["Iceberg lettuce Lactuca sativa", "crisphead iceberg lettuce"] },
  661: { cultivar: "Лоло Роса", en: "Lollo Rossa", latin: "Lactuca sativa 'Lollo Rossa'", q: ["Lollo Rossa lettuce", "Lactuca sativa Lollo Rossa"] },
  658: { cultivar: "Лоло Бионда", en: "Lollo Bionda", latin: "Lactuca sativa 'Lollo Bionda'", q: ["Lollo Bionda lettuce", "Lactuca sativa Lollo Bionda"] },
  655: { cultivar: "Зимна маслена глава", en: "winter butterhead", latin: "Lactuca sativa var. capitata", q: ["winter butterhead lettuce", "Butterhead lettuce Lactuca"] },
  652: { cultivar: "Старозагорски камуш", en: "Starozagorski kamush", latin: "Allium porrum 'Starozagorski kamush'", q: ["Starozagorski kamush leek", "Старозагорски камуш праз"] },
  649: { cultivar: "Гигант Прага", en: "Giant Prague", latin: "Apium graveolens var. rapaceum 'Giant Prague'", q: ["Giant Prague celeriac", "Apium graveolens Giant Prague"] },
  646: { cultivar: "Глориета F1", en: "Glorietta F1", latin: "Raphanus sativus 'Glorietta'", q: ["Glorietta F1 radish Sakata"] },
  643: { cultivar: "червени едри (неназовани)", en: "large red radish", latin: "Raphanus sativus", q: ["large red radish Raphanus"], unnamed: true },
  640: { cultivar: "Жълти моркови (неназовани)", en: "yellow carrot", latin: "Daucus carota", q: ["yellow carrot Daucus carota cultivar"], unnamed: true },
  639: { cultivar: "Курода Шантене", en: "Kuroda Chantenay", latin: "Daucus carota 'Kuroda'", q: ["Kuroda Chantenay carrot", "Chantenay Kuroda carrot"] },
  636: { cultivar: "Нантски", en: "Nantes", latin: "Daucus carota 'Nantes'", q: ["Nantes carrot", "Daucus carota Nantes"] },
  635: { cultivar: "Блек бюти", en: "Black Beauty", latin: "Cucurbita pepo 'Black Beauty'", q: ["Black Beauty zucchini", "Cucurbita pepo Black Beauty"] },
  632: { cultivar: "Изобилна", en: "Izobilna", latin: "Cucurbita pepo 'Izobilna'", q: ["тиквички Изобилна", "Izobilna zucchini"] },
  629: { cultivar: "Балкан", en: "Balkan cabbage", latin: "Brassica oleracea 'Balkan'", q: ["зеле Балкан", "Balkan cabbage Bulgaria"] },
  626: { cultivar: "Кьосе", en: "Kyose", latin: "Brassica oleracea 'Kyose'", q: ["зеле Кьосе", "Kyose cabbage"] },
  623: { cultivar: "Маратон", en: "Marathon F1", latin: "Brassica oleracea var. italica 'Marathon'", q: ["Marathon broccoli F1 Sakata", "Brassica Marathon broccoli"] },
  620: { cultivar: "Слоново ухо", en: "Elephant ear pepper", latin: "Capsicum annuum", q: ["elephant ear pepper Capsicum", "Слоново ухо пипер"] },
  616: { cultivar: "Раниа F1", en: "Rania F1", latin: "Solanum melongena 'Rania'", q: ["Rania F1 eggplant", "патладжан Раниа"] },
  613: { cultivar: "Класик F1", en: "Classic F1", latin: "Solanum melongena 'Classic'", q: ["Classic F1 eggplant", "патладжан Класик F1"] },
  610: { cultivar: "Каптур F1", en: "Capture F1", latin: "Capsicum annuum 'Capture'", q: ["Capture F1 pepper", "пипер Каптур F1"] },
  597: { cultivar: "кръгли екзотични", en: "round exotic carrot", latin: "Daucus carota", q: ["Paris Market carrot", "round carrot cultivar"], unnamed: true },
  558: { cultivar: "Рибки БГ леко люти", en: "BG mildly hot fish pepper", latin: "Capsicum annuum", q: ["пипер Рибки България"] },
  557: { cultivar: "Чорбаджийски", en: "Chorbadzhiyski", latin: "Capsicum annuum 'Chorbadzhiyski'", q: ["Чорбаджийски пипер", "Chorbadzhiyski pepper"] },
  552: { cultivar: "Чорбаджийски рибки F1", en: "Chorbadzhiyski ribki F1", latin: "Capsicum annuum", q: ["Чорбаджийски рибки F1"] },
  551: { cultivar: "лют оранжев Чорбаджийски F1", en: "orange hot Chorbadzhiyski F1", latin: "Capsicum annuum", q: ["оранжев Чорбаджийски F1"] },
  547: { cultivar: "Тести Кинг F1", en: "Tasty King F1", latin: "Cucumis sativus 'Tasty King'", q: ["Tasty King cucumber Tokita"] },
  546: { cultivar: "Тести Голд F1", en: "Tasty Gold F1", latin: "Cucumis sativus 'Tasty Gold'", q: ["Tasty Gold cucumber Tokita"] },
  545: { cultivar: "Тести Грийн F1", en: "Tasty Green F1", latin: "Cucumis sativus 'Tasty Green'", q: ["Tasty Green cucumber Sakata"] },
  541: { cultivar: "Гергана", en: "Gergana", latin: "Cucumis sativus 'Gergana'", q: ["Gergana cucumber", "краставици Гергана"] },
  538: { cultivar: "Сандра F1", en: "Sandra F1", latin: "Cucumis sativus 'Sandra'", q: ["Sandra F1 cucumber"] },
  535: { cultivar: "Гизда Крокодилки", en: "Gizda Krokodilki", latin: "Cucumis sativus 'Gizda'", q: ["Гизда Крокодилки", "Gizda cucumber"] },
  532: { cultivar: "Флорияна F1", en: "Floriana F1", latin: "Cucumis sativus 'Floriana'", q: ["Floriana F1 cucumber", "краставици Флорияна"] },
  528: { cultivar: "Екселсиор F1", en: "Excelsior F1", latin: "Cucumis sativus 'Excelsior'", q: ["Excelsior F1 gherkin", "корнишони Екселсиор"] },
  524: { cultivar: "Листна целина (неназована)", en: "leaf celery", latin: "Apium graveolens var. secalinum", q: ["leaf celery Apium graveolens secalinum"], unnamed: true },
  521: { cultivar: "Местна чубрица", en: "local summer savory", latin: "Satureja hortensis", q: ["Satureja hortensis summer savory"] },
  518: { cultivar: "Местен копър", en: "local dill", latin: "Anethum graveolens", q: ["Anethum graveolens dill plant"] },
  515: { cultivar: "Италиянски гигант", en: "Italian Giant parsley", latin: "Petroselinum crispum var. neapolitanum 'Gigante d'Italia'", q: ["Gigante di Napoli parsley", "Italian Giant parsley", "Petroselinum neapolitanum"] },
  512: { cultivar: "Джоджен", en: "spearmint", latin: "Mentha spicata", q: ["Mentha spicata spearmint plant"] },
  509: { cultivar: "Мента (неназована)", en: "mint", latin: "Mentha", q: ["Mentha piperita peppermint plant"], unnamed: true },
  507: { cultivar: "Девисил", en: "lovage", latin: "Levisticum officinale", q: ["Levisticum officinale lovage"] },
  504: { cultivar: "Босилек (неназован)", en: "basil", latin: "Ocimum basilicum", q: ["Ocimum basilicum basil plant"], unnamed: true },
  501: { cultivar: "Гарденерс Делайт", en: "Gardener's Delight", latin: "Solanum lycopersicum 'Gardener's Delight'", q: ["Gardener's Delight tomato", "Gardeners Delight tomato"] },
  497: { cultivar: "огнено чери F1", en: "Fire Cherry F1", latin: "Solanum lycopersicum", q: ["огнено чери F1 домат"] },
  494: { cultivar: "Шоколадова чушка F1", en: "Chocolate Pepper F1", latin: "Solanum lycopersicum", q: ["chocolate pepper tomato F1"] },
  491: { cultivar: "Бабино чудо F1", en: "Babino chudo F1", latin: "Solanum lycopersicum", q: ["Бабино чудо F1 домат"] },
  488: { cultivar: "Розамакс", en: "Rosamax", latin: "Solanum lycopersicum 'Rosamax'", q: ["Rosamax tomato", "домати Розамакс"] },
  484: { cultivar: "Меделина F1", en: "Medelina F1", latin: "Solanum lycopersicum 'Medelina'", q: ["Medelina tomato", "Меделина F1 домат"] },
  481: { cultivar: "Розов дар F1", en: "Rozov dar F1", latin: "Solanum lycopersicum", q: ["Розов дар F1 домат"] },
  478: { cultivar: "Червен градински F1", en: "Red Garden F1", latin: "Solanum lycopersicum", q: ["Червен градински F1 домат"] },
  475: { cultivar: "Момини сълзи F1", en: "Momini salzi F1", latin: "Solanum lycopersicum", q: ["Момини сълзи домат"] },
  472: { cultivar: "Български трапезен F1", en: "Bulgarian table F1", latin: "Solanum lycopersicum", q: ["Български трапезен F1 домат"] },
  469: { cultivar: "Николина F1", en: "Nikolina F1", latin: "Solanum lycopersicum 'Nikolina'", q: ["Nikolina F1 tomato", "Николина F1 домат"] },
  466: { cultivar: "Паулина", en: "Paulina", latin: "Solanum lycopersicum 'Paulina'", q: ["Paulina tomato", "Паулина домат"] },
  463: { cultivar: "Ръгби F1", en: "Rugby F1", latin: "Solanum lycopersicum 'Rugby'", q: ["Rugby F1 tomato GEOSEM"] },
  460: { cultivar: "Трой F1", en: "Troy F1", latin: "Solanum lycopersicum 'Troy'", q: ["Troy F1 tomato Sakata"] },
  457: { cultivar: "Миляна", en: "Milyana", latin: "Solanum lycopersicum 'Milyana'", q: ["Миляна домат", "Milyana tomato"] },
  342: { cultivar: "Сърцето на Албенга", en: "Cuore di Bue di Albenga", latin: "Solanum lycopersicum 'Cuore di Bue'", q: ["Cuore di Bue Albenga tomato", "Oxheart Albenga tomato"] },
  339: { cultivar: "Рио Гранде", en: "Rio Grande", latin: "Solanum lycopersicum 'Rio Grande'", q: ["Rio Grande tomato cultivar", "Solanum lycopersicum Rio Grande"] },
  336: { cultivar: "Чери жълт крушовиден", en: "Yellow Pear", latin: "Solanum lycopersicum 'Yellow Pear'", q: ["Yellow Pear tomato", "Solanum lycopersicum Yellow Pear"] },
  333: { cultivar: "Рома", en: "Roma", latin: "Solanum lycopersicum 'Roma'", q: ["Roma tomato cultivar", "Solanum lycopersicum Roma VF"] },
  330: { cultivar: "Сан Марцано", en: "San Marzano", latin: "Solanum lycopersicum 'San Marzano'", q: ["San Marzano tomato", "Solanum lycopersicum San Marzano"] },
  325: { cultivar: "Трапезица", en: "Trapezitsa", latin: "Solanum lycopersicum 'Trapezitsa'", q: ["Trapezitsa tomato"] },
  322: { cultivar: "Биволско сърце червено БГ", en: "red oxheart BG", latin: "Solanum lycopersicum", q: ["oxheart tomato Cuore di Bue red"] },
  319: { cultivar: "Идеал", en: "Ideal", latin: "Solanum lycopersicum 'Ideal'", q: ["Ideal tomato Bulgaria", "домати Идеал"] },
};

const products = JSON.parse(readFileSync(resolve("docs/SEMENCE_P02_PUBLIC_CATALOGUE/catalogue_staging.json"), "utf8")).products;
if (products.length !== 173) throw new Error(`Expected 173 products, found ${products.length}`);

function licenceOf(info) {
  const meta = info?.extmetadata ?? {};
  return {
    short: meta.LicenseShortName?.value ?? "",
    url: meta.LicenseUrl?.value ?? "",
    artist: (meta.Artist?.value ?? "").replace(/<[^>]+>/g, "").trim(),
    credit: (meta.Credit?.value ?? "").replace(/<[^>]+>/g, "").trim(),
    description: (meta.ImageDescription?.value ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(),
  };
}

function reusable(short) {
  return allowedLicences.test(short.replace(/[-_]/g, " "));
}

async function commonsSearch(query) {
  const search = new URL(endpoint);
  search.search = new URLSearchParams({
    action: "query",
    format: "json",
    origin: "*",
    generator: "search",
    gsrsearch: query,
    gsrnamespace: "6",
    gsrlimit: "8",
    prop: "imageinfo",
    iiprop: "url|size|mime|extmetadata",
    iiextmetadatafilter: "LicenseShortName|LicenseUrl|Artist|Credit|ImageDescription|ObjectName",
    iiurlwidth: "1600",
  }).toString();
  const response = await fetch(search, { headers: { "User-Agent": userAgent, Accept: "application/json" } });
  if (!response.ok) throw new Error(`Commons ${response.status} for ${query}`);
  const data = await response.json();
  return Object.values(data.query?.pages ?? {});
}

function candidate(page, query) {
  const info = page.imageinfo?.[0];
  if (!info) return null;
  const rights = licenceOf(info);
  const title = (page.title ?? "").replace(/^File:/, "");
  const blob = `${title} ${rights.description}`.toLowerCase();
  if (rejectText.test(blob)) return { title, query, rejected: "packaging_or_text_overlay", rights };
  if (!reusable(rights.short)) return { title, query, rejected: `licence:${rights.short || "unknown"}`, rights };
  if ((info.width ?? 0) < 480 || (info.height ?? 0) < 360) {
    return { title, query, rejected: "too_small", rights, width: info.width, height: info.height };
  }
  return {
    title,
    query,
    rejected: null,
    mime: info.mime,
    width: info.width,
    height: info.height,
    url: info.url,
    thumb: info.thumburl,
    pageUrl: `https://commons.wikimedia.org/wiki/${encodeURIComponent(page.title)}`,
    rights,
  };
}

const rows = [];
for (const [index, product] of products.entries()) {
  const sourceId = product.source_product_id;
  const entry = meta[sourceId];
  if (!entry) throw new Error(`Missing research metadata for ${sourceId} ${product.product_name}`);
  const queries = entry.q.slice(0, 2);
  const found = [];
  const rejected = [];
  for (const query of queries) {
    try {
      const pages = await commonsSearch(query);
      for (const page of pages) {
        const item = candidate(page, query);
        if (!item) continue;
        if (item.rejected) rejected.push(item);
        else found.push(item);
      }
    } catch (error) {
      rejected.push({ title: "", query, rejected: String(error) });
    }
    await new Promise((resolveWait) => setTimeout(resolveWait, 120));
  }
  const unique = [];
  const seen = new Set();
  for (const item of found) {
    if (seen.has(item.title)) continue;
    seen.add(item.title);
    unique.push(item);
  }
  rows.push({
    sourceId,
    productId: product.source_key,
    name: product.product_name,
    brands: product.brands ?? [],
    cultivar: entry.cultivar,
    cultivarEn: entry.en,
    botanical: entry.latin,
    unnamed: Boolean(entry.unnamed),
    queries,
    candidates: unique.slice(0, 6),
    rejectedSample: rejected.slice(0, 4).map(({ title, query, rejected: reason }) => ({ title, query, reason })),
  });
  process.stdout.write(`${index + 1}/173 ${sourceId} ${entry.cultivar} candidates=${unique.length}\n`);
}

mkdirSync(resolve("data/private/p02c"), { recursive: true });
const out = resolve("data/private/p02c/commons-research.json");
writeFileSync(out, `${JSON.stringify({ generatedOn: new Date().toISOString().slice(0, 10), rows }, null, 2)}\n`);
const withCandidates = rows.filter((row) => row.candidates.length > 0).length;
process.stdout.write(`wrote ${out}; ${withCandidates}/173 products have reusable Commons candidates\n`);

/**
 * Эд хөрөнгийн Кодчилол — «Нэр» жагсаалтыг (кодын 3 дахь хэсэг) бөөнөөр оруулна.
 * Эх сурвалж: «Эд хөрөнгө бүртгэл 2026 он 12-р сар».
 *
 * Ажиллуулах:
 *   npx tsx --env-file=.env.local scripts/seed-asset-names.ts          # хуурай гүйлт
 *   npx tsx --env-file=.env.local scripts/seed-asset-names.ts --apply  # бичнэ
 *
 * Дахин ажиллуулахад аюулгүй: бүртгэлтэй нэрийг давхар нэмэхгүй, үсэгтэй
 * нэрийн үсгийг солихгүй (кодын багц түгжээтэй байж болно), бусдын эзэлсэн
 * үсгийг авахгүй — зөрчлийг тайлагнаад алгасна.
 *
 * Шаардлагатай env (.env.local): DATABASE_URL
 */
import { createDbPool, resolveDatabaseUrl } from "../src/lib/db/createPool";

/** [нэр, үсэг] — үсэг нь 2 кирилл том үсэг, жагсаалт дотор давхцахгүй */
const NAMES: [string, string][] = [
  // Гал тогоо — аяга таваг, хэрэгсэл
  ["Цайны аяга", "ЦА"],
  ["Хоолны аяга", "ХА"],
  ["Таваг /том/", "ТТ"],
  ["Таваг /дунд/", "ТД"],
  ["Таваг /жижиг/", "ТЖ"],
  ["Стакан", "СК"],
  ["Амны халбага", "АХ"],
  ["Хоолны халбага", "ХХ"],
  ["Жижиг халбага", "ЖХ"],
  ["Сэрээ", "СЭ"],
  ["Хоолны халбаганы ком 4 ш, тогтоогчтойгоо", "ХК"],
  ["Боорцгийн шүүр", "БШ"],
  ["Шанага", "ШН"],
  ["Цайны шүүр", "ЦШ"],
  ["Хутга", "ХТ"],
  ["Заазуур", "ЗЗ"],
  ["Элдүүр", "ЭЛ"],
  ["Ганбанз", "ГБ"],
  ["Жин", "ЖН"],
  ["Хоолны сав", "ХС"],
  ["Тогоо", "ТГ"],
  ["Төмс шарагч", "ТШ"],
  ["Хүнсний миксер", "ХМ"],
  ["Ногоо хэрчигч", "НХ"],
  ["Ус буцалгагч", "УБ"],
  ["Будаа агшаагч", "БА"],
  ["Хөргөгч", "ХР"],
  ["Хөлдөөгч", "ХД"],
  ["Халуун сав", "ХЛ"],
  ["Кофе чанагч", "КЧ"],
  ["Гурил будааны савны ком", "ГС"],
  ["Паднус", "ПД"],
  ["Печь", "ПЧ"],
  ["Плитка", "ПЛ"],
  ["Зуух", "ЗХ"],
  ["Хэншүү сорогч", "ХЭ"],
  ["Аяга угаагч машин", "АУ"],
  ["Бойлуур", "БО"],
  ["Угаалтуур", "УГ"],
  ["Хогийн сав", "ХГ"],
  ["Усны сав", "УС"],
  ["Помп", "ПМ"],
  ["Тонны сав", "ТН"],
  ["Цэцэгийн сав", "ЦС"],
  ["Гал тогооны тавилга", "ГТ"],
  // Ахуй, цэвэрлэгээ, тавилга
  ["Хөшиг", "ХӨ"],
  ["Угаалгын машин", "УМ"],
  ["Тоос сорогч", "ТО"],
  ["Цахилгаан шал угаагч", "ЦУ"],
  ["Механик шал угаагч", "МУ"],
  ["00 цаас тогтоогч", "ОЦ"],
  ["Шингэн савангийн сав", "ШС"],
  ["Суултуур", "СУ"],
  ["Тольтой тавиур", "ТЛ"],
  ["Салфетканы сав", "СС"],
  ["00 сойз", "ОС"],
  ["Гутлын тавиур", "ГУ"],
  ["Локер", "ЛК"],
  ["Гудас", "ГД"],
  ["Эсгий олбого", "ЭО"],
  ["Ширдэг", "ШД"],
  ["Авдар", "АВ"],
  ["Ширээ", "ШР"],
  ["Сандал", "СН"],
  ["TV", "ТВ"],
  ["TV суурь", "ВС"],
  // Хөгжим, дуу авиа
  ["Гитар", "ГР"],
  ["Товшуур", "ТР"],
  ["Алтай ятга", "АЯ"],
  ["Хэнгэрэг", "ХН"],
  ["Шагай", "ШГ"],
  ["Аман хуур", "АМ"],
  ["Эвэр бүрээ", "ЭБ"],
  ["Босоо ятга", "БЯ"],
  ["Сонсголонт ятга", "СЯ"],
  ["Casio", "КС"],
  ["Морин хуур", "МХ"],
  ["Хөгжмийн хайрцаг", "ХЖ"],
  ["Өсгөгч", "ӨС"],
  ["Дууны холигч", "ДХ"],
  ["Микрофон", "МК"],
  ["Кабель", "КБ"],
  ["Интерфейс", "ИН"],
  ["Гинбал", "ГН"],
  ["Чихэвч", "ЧХ"],
  ["Candle", "КД"],
  ["Микрофон тогтоогч", "МТ"],
  ["Утас тогтоогч", "УТ"],
  ["Уртасгагч", "УР"],
  ["Студын хаалт", "СХ"],
  ["Нотны тавиур", "НТ"],
  ["Таблет", "ТБ"],
  ["Пик хэвлэгч", "ПХ"],
  ["Жоёо", "ЖО"],
  ["Гитарын өнгө шилжүүлэгч", "ГШ"],
  // Аялал, гадаа, барилга байгууламж
  ["Битүү чанагч", "БЧ"],
  ["Паар", "ПА"],
  ["Тень", "ТЕ"],
  ["Газан билетка", "ГЗ"],
  ["Баллон", "БЛ"],
  ["Хөөсөн дэвсгэр", "ДВ"],
  ["Амсар дарагч", "АД"],
  ["Вакуумжуулагч", "ВК"],
  ["Принтер", "ПР"],
  ["Асар", "АС"],
  ["Майхан", "МЙ"],
  ["Контейнер", "КТ"],
  ["Портер", "ПТ"],
  ["Харуулын цамхаг", "ХЦ"],
  ["Байшин", "БЙ"],
  ["Цомцог гэр", "ЦГ"],
  ["Хайч", "ХЧ"],
  ["Хувцасны шүүгээ", "ХВ"],
  // Багаж хэрэгсэл
  ["Цахилгаан хөрөө", "ЦХ"],
  ["Гар хөрөө", "ГХ"],
  ["Цахилгаан таслагч", "ЦТ"],
  ["Суурин таслагч", "СТ"],
  ["Самурай хөрөө", "СМ"],
  ["Тавлагч", "ТА"],
  ["Таслагчийн суурь", "ТС"],
  ["А шат", "ША"],
  ["Тэгш ус", "ТУ"],
  ["Япон шат", "ЯШ"],
  ["Хадаасны лоом", "ЛМ"],
  ["Халаадаг буу", "ХБ"],
  ["Хүрз", "ХЗ"],
  ["Жоотуу", "ЖТ"],
  ["Молдок", "МД"],
  ["Эвхдэг шат", "ЭШ"],
  ["Шугам", "ШМ"],
  ["Цахилгаан дрилл", "ЦД"],
  ["Алх", "АЛ"],
  ["Лантуу", "ЛН"],
  ["Сүх", "СҮ"],
  ["Багажны хайрцаг", "БЖ"],
  ["Булан баригч", "ББ"],
  ["Гаазуу", "ГА"],
  ["Гагнуурын аппарат", "ГГ"],
  ["Дарцаг", "ДЦ"],
  ["Автирк", "АТ"],
  ["Бахь", "БХ"],
  ["Шпател", "ШП"],
  ["Сийрэгжүүлэгч", "СЖ"],
  ["Тармуур", "ТМ"],
  ["Сүүдрэвч", "СД"],
  ["Тусгай түлхүүр", "ТҮ"],
  ["Тэрэг", "ТЭ"],
  ["Хашааны хаалга", "ХШ"],
  ["Хамуур", "ХУ"],
  ["Шавар зуурагч", "ШЗ"],
  ["Хор цацагч", "ХО"],
  ["Хийн буу", "ХИ"],
  ["Ширээний бүтээлэг", "ШБ"],
  ["Өнхрүүшний иш", "ӨИ"],
  ["Савар", "СВ"],
  ["Мөс хагалагч", "МӨ"],
];

/** Нэрийг харьцуулах түлхүүр — API-ийн `sameName`-тай ижил дүрэм */
const key = (name: string) => name.trim().replace(/\s+/g, " ").toLowerCase();

/** Жагсаалт өөрөө зөв эсэх — 2 кирилл том үсэг, нэр ба үсэг давхцахгүй */
function validateList() {
  const names = new Map<string, string>();
  const letters = new Map<string, string>();
  const problems: string[] = [];
  for (const [name, letter] of NAMES) {
    if (!/^[А-ЯЁӨҮ]{2}$/.test(letter)) problems.push(`«${name}»: "${letter}" нь 2 кирилл том үсэг биш`);
    if (name.length > 60) problems.push(`«${name}»: нэр 60 тэмдэгтээс урт`);
    if (names.has(key(name))) problems.push(`«${name}»: нэр давхардсан`);
    if (letters.has(letter)) problems.push(`"${letter}": «${letters.get(letter)}» ба «${name}» давхцав`);
    names.set(key(name), letter);
    letters.set(letter, name);
  }
  if (problems.length) {
    console.error("Жагсаалт алдаатай:\n  " + problems.join("\n  "));
    process.exit(1);
  }
}

async function main() {
  validateList();

  const apply = process.argv.includes("--apply");
  const connectionString = resolveDatabaseUrl();
  if (!connectionString) {
    console.error("DATABASE_URL (эсвэл MYSQL_URL) тохируулаагүй байна (.env.local).");
    process.exit(1);
  }

  const pool = createDbPool(connectionString, 1);
  const client = await pool.connect();
  let added = 0;
  let lettered = 0;
  let same = 0;
  const conflicts: string[] = [];

  try {
    await client.query("BEGIN");
    await client.query("LOCK TABLE asset_names IN SHARE ROW EXCLUSIVE MODE");

    const { rows } = await client.query<{ id: string; name: string; code_letter: string; position: number }>(
      "SELECT id, name, code_letter, position FROM asset_names"
    );
    const byName = new Map(rows.map((row) => [key(row.name), row]));
    const byLetter = new Map(rows.filter((row) => row.code_letter).map((row) => [row.code_letter, row.name]));
    let position = rows.reduce((max, row) => Math.max(max, row.position), -1) + 1;

    for (const [name, letter] of NAMES) {
      const existing = byName.get(key(name));
      const holder = byLetter.get(letter);

      if (existing?.code_letter) {
        // Үсэгтэй нэрийг хөндөхгүй — кодын багц нь ашиглагдаж байж болно
        if (existing.code_letter === letter) same++;
        else conflicts.push(`«${name}» аль хэдийн "${existing.code_letter}" үсэгтэй (санал: "${letter}") — хэвээр үлдээв`);
        continue;
      }
      if (holder && key(holder) !== key(name)) {
        conflicts.push(`"${letter}" үсгийг «${holder}» эзэлсэн — «${name}»-г алгасав`);
        continue;
      }

      if (existing) {
        await client.query("UPDATE asset_names SET code_letter = $1 WHERE id = $2", [letter, existing.id]);
        lettered++;
      } else {
        await client.query("INSERT INTO asset_names (name, code_letter, position) VALUES ($1, $2, $3)", [
          name,
          letter,
          position++,
        ]);
        added++;
      }
      byLetter.set(letter, name);
    }

    await client.query(apply ? "COMMIT" : "ROLLBACK");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
    await pool.end();
  }

  console.log(`${apply ? "БИЧИВ" : "ХУУРАЙ ГҮЙЛТ (бичээгүй — --apply нэмнэ)"}: жагсаалтад ${NAMES.length} нэр`);
  console.log(`  шинээр нэмсэн: ${added}`);
  console.log(`  үсэг оноосон (нэр нь байсан): ${lettered}`);
  console.log(`  аль хэдийн ижил: ${same}`);
  console.log(`  зөрчил: ${conflicts.length}`);
  for (const line of conflicts) console.log(`    - ${line}`);
  if (conflicts.length) process.exitCode = 2;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

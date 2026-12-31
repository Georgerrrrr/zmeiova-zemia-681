// Версия само за приложенията: маха official/start.js от списъка, затова официалният сървър (official/obnova.js) я подминава.
// Следващата версия с този файл в списъка пак го обновява. Ползване: node tools/bez-sarvar.mjs <igra.json>
import fs from 'node:fs';
const f = process.argv[2], m = JSON.parse(fs.readFileSync(f, 'utf8')); if (!m.files['official/start.js']) throw new Error('Няма official/start.js в списъка: провери official/obnova.js');
delete m.files['official/start.js']; fs.writeFileSync(f, JSON.stringify(m)); console.log(`${m.version}: само за приложенията, официалният сървър чака`);

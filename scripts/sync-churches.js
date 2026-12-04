const pool = require('../src/db');
const { syncChurchDirectory } = require('../src/utils/churchDirectory');
syncChurchDirectory().then(count => {
  console.log(`Cadastro sincronizado: ${count} igrejas da relação oficial. Contatos, situação e pedidos preservados.`);
}).catch(error => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => pool.end());

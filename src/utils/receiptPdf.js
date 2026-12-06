function drawReceiptPdf(doc, request) {
  doc.rect(0, 0, doc.page.width, 105).fill('#152A45');
  doc.fillColor('#C7D8EF').font('Helvetica-Bold').fontSize(10).text('ICM PERNAMBUCO / SONORIZAÇÃO', 42, 28);
  doc.fillColor('#FFFFFF').fontSize(23).text('Comprovante de recebimento', 42, 52, { width: 510 });
  doc.fillColor('#152A45').fontSize(12).text('Pedido recebido e registrado no sistema', 42, 137);
  doc.font('Helvetica').fontSize(11).moveDown().text('Igreja: ' + request.church_name, { width: 510 });
  doc.text('Código da igreja: ' + request.church_code).moveDown();
  doc.font('Helvetica-Bold').fontSize(17).text(request.public_code || request.protocol);
  doc.font('Helvetica').fontSize(10).moveDown().text('Protocolo: ' + request.protocol);
  doc.text('Recebido em: ' + new Date(request.created_at).toLocaleString('pt-BR', { timeZone: 'America/Fortaleza' }) + ' (horário de Brasília)');
  doc.moveDown(2).fontSize(11).text('Guarde o código acima para consultar o andamento em Acompanhar pedido.');
  doc.moveDown().fillColor('#617087').fontSize(10).text('Este documento confirma o recebimento da OS. A aprovação e o atendimento dependem da avaliação da equipe técnica.');
}
module.exports = { drawReceiptPdf };

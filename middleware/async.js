// Bungkus handler async agar rejection diteruskan ke error-handler Express (JSON 5xx),
// bukan menjadi unhandled rejection yang menggantung respons klien.
function ah(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

module.exports = { ah };
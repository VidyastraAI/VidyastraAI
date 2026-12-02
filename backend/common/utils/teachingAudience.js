const findFacultyCourses = require('./facultyCourses');
const AppError = require('./AppError');

module.exports = async function teachingAudience(user, course, additional = []) {
  if (typeof additional === 'string') {
    try { additional = JSON.parse(additional); } catch { throw new AppError('Choose valid sections.', 400); }
  }
  if (!Array.isArray(additional) || additional.some(code => typeof code !== 'string') || additional.length > 100) throw new AppError('Choose valid sections.', 400);
  const codes = [...new Set([course, ...additional])];
  const owned = await findFacultyCourses(user, { code: { $in: codes } });
  const primary = owned.find(c => c.code === course);
  if (!primary || owned.length !== codes.length) throw new AppError('Choose only courses you teach.', 403);
  if (codes.length > 1 && (!primary.classKey || owned.some(c => !c.classKey || c.catalogCode !== primary.catalogCode ||
      c.department !== primary.department || c.semester !== primary.semester || c.academicTerm !== primary.academicTerm)))
    throw new AppError('Additional sections must teach the same subject in the same program, semester and term.', 400);
  return codes;
};

// backend/utils/catalog.js  — shared search / filter / sort / paginate for the browse pages
import { poolPromise } from "../db.js";
import { sql, applyFilters, parseLimit } from "./dbHelpers.js";

/**
 * Returns { rows, total, page, limit }.
 *  spec        : filters, same format as applyFilters ( param -> [column, type, op] )
 *  searchExpr  : SQL expression searched with LIKE; every word typed must match ("toyota corolla" works)
 *  sorts       : whitelist { key: "ORDER BY expression" }  (the client only sends the key)
 */
export const queryCatalog = async (req, { select, from, spec, searchExpr, sorts, defaultSort }) => {
  const pool = await poolPromise;
  const limit = parseLimit(req, 12, 100);
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const terms = String(req.query.search ?? "").trim().split(/\s+/).filter(Boolean).slice(0, 5);

  const build = () => {
    const request = pool.request();
    let where = applyFilters(request, req.query, spec);
    terms.forEach((t, i) => {
      request.input(`s${i}`, sql.VarChar(60), `%${t}%`);
      where += `${where ? " AND" : "WHERE"} ${searchExpr} LIKE @s${i}`;
    });
    return { request, where };
  };

  const a = build();
  const b = build();
  const order = sorts[req.query.sort] ?? sorts[defaultSort];

  const [rows, count] = await Promise.all([
    a.request.input("offset", sql.Int, (page - 1) * limit).input("limit", sql.Int, limit)
      .query(`SELECT ${select} FROM ${from} ${a.where} ORDER BY ${order} OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY`),
    b.request.query(`SELECT COUNT(*) AS total FROM ${from} ${b.where}`),
  ]);
  return { rows: rows.recordset, total: count.recordset[0].total, page, limit };
};
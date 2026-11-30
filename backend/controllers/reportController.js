// backend/controllers/reportController.js  (MIS dashboards: one endpoint per reporting view)
import { poolPromise } from "./../db.js";
import { sendError } from "../utils/dbHelpers.js";

const reader = (query) => async (req, res) => {
  try {
    const pool = await poolPromise;
    const result = await pool.request().query(query);
    res.json({ success: true, data: result.recordset });
  } catch (error) { sendError(res, error); }
};

export const getSalesByBranchModel = reader(`SELECT BranchName AS branch, Make AS make, Model AS model, UnitsSold AS unitsSold, Revenue AS revenue
                                             FROM SalesByBranchModelView ORDER BY BranchName, Revenue DESC`);
export const getStockAgeing = reader(`SELECT BranchName AS branch, ItemType AS itemType, AgeBucket AS ageBucket, Items AS items, AvgDaysInStock AS avgDaysInStock
                                      FROM StockAgeingView ORDER BY BranchName, ItemType, AvgDaysInStock`);
export const getLeadResponse = reader(`SELECT BranchName AS branch, AssignedInquiries AS assignedInquiries, AvgDaysToAssign AS avgDaysToAssign
                                       FROM LeadResponseTimeView ORDER BY BranchName`);
export const getApprovalSummary = reader(`SELECT RequestType AS type, RStatus AS status, Requests AS requests
                                          FROM ApprovalSummaryView ORDER BY RequestType, RStatus`);
export const getBudgetVsSpent = reader(`SELECT BranchID AS branchId, BranchName AS branch, BudgetNum AS budgetNum, PeriodStart AS periodStart,
                                               Budget AS budget, Spent AS spent
                                        FROM BudgetVsSpentView ORDER BY BranchID, PeriodStart`);
// indexed view: NOEXPAND forces SQL Server to read the materialised result
export const getFinanceSummary = reader(`SELECT ForBranch AS branchId, Category AS category, Direction AS direction, Yr AS year, Mth AS month,
                                                TotalAmount AS totalAmount, TxnCount AS txnCount
                                         FROM dbo.FinanceSummaryIndexed WITH (NOEXPAND) ORDER BY Yr, Mth`);
export const getInquiryFunnel = reader(`SELECT b.BranchName AS branch, q.InquiryStatus AS status, COUNT(*) AS inquiries
                                        FROM Inquiry q JOIN Branch b ON b.BranchID = q.PreferredBranch
                                        GROUP BY b.BranchName, q.InquiryStatus ORDER BY b.BranchName`);
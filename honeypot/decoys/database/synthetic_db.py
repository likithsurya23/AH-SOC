import re
import time
from dataclasses import dataclass
from typing import List, Optional, Tuple


@dataclass
class QueryOutcome:
    query: str
    columns: Optional[List[str]]
    rows: Optional[List[List[str]]]
    affected_rows: int
    error_code: Optional[int]
    error_message: Optional[str]
    summary_text: str
    latency_ms: float


class SyntheticMySQLState:
    """
    In-memory, per-session synthetic MySQL database simulator.
    Never connects to or executes queries against any real database.
    """

    def __init__(self, default_db: str = "corp_ledger") -> None:
        self.current_db = default_db
        self.databases = {
            "corp_ledger": {
                "users": {
                    "columns": ["id", "username", "role", "status"],
                    "rows": [
                        ["1", "svc_billing", "operator", "active"],
                        ["2", "auditor_ro", "readonly", "active"],
                    ],
                },
                "invoices": {
                    "columns": ["invoice_id", "vendor", "amount_usd", "status"],
                    "rows": [
                        ["INV-2041", "Northwind Logistics", "1420.00", "paid"],
                        ["INV-2042", "Contoso Cloud", "3890.50", "pending"],
                    ],
                },
            },
            "information_schema": {
                "TABLES": {
                    "columns": ["TABLE_SCHEMA", "TABLE_NAME", "TABLE_TYPE"],
                    "rows": [
                        ["corp_ledger", "users", "BASE TABLE"],
                        ["corp_ledger", "invoices", "BASE TABLE"],
                    ],
                }
            },
        }

    def execute(self, raw_query: str) -> QueryOutcome:
        started = time.perf_counter()
        query = raw_query.strip().rstrip(";").strip()
        upper = query.upper()

        if not query:
            return QueryOutcome(
                query=raw_query,
                columns=None,
                rows=None,
                affected_rows=0,
                error_code=1065,
                error_message="Query was empty",
                summary_text="ERROR 1065: Query was empty",
                latency_ms=round((time.perf_counter() - started) * 1000.0, 2),
            )

        if upper == "SHOW DATABASES":
            rows = [[db] for db in self.databases.keys()]
            return QueryOutcome(
                query=query,
                columns=["Database"],
                rows=rows,
                affected_rows=0,
                error_code=None,
                error_message=None,
                summary_text=f"{len(rows)} database(s) returned",
                latency_ms=round((time.perf_counter() - started) * 1000.0, 2),
            )

        if upper.startswith("USE "):
            target = query[4:].strip().strip("`")
            if target in self.databases:
                self.current_db = target
                return QueryOutcome(
                    query=query,
                    columns=None,
                    rows=None,
                    affected_rows=0,
                    error_code=None,
                    error_message=None,
                    summary_text=f"Database changed to {target}",
                    latency_ms=round((time.perf_counter() - started) * 1000.0, 2),
                )
            return QueryOutcome(
                query=query,
                columns=None,
                rows=None,
                affected_rows=0,
                error_code=1049,
                error_message=f"Unknown database '{target}'",
                summary_text=f"ERROR 1049: Unknown database '{target}'",
                latency_ms=round((time.perf_counter() - started) * 1000.0, 2),
            )

        if upper == "SHOW TABLES":
            tables = self.databases.get(self.current_db, {})
            rows = [[t] for t in tables.keys()]
            return QueryOutcome(
                query=query,
                columns=[f"Tables_in_{self.current_db}"],
                rows=rows,
                affected_rows=0,
                error_code=None,
                error_message=None,
                summary_text=f"{len(rows)} table(s) returned",
                latency_ms=round((time.perf_counter() - started) * 1000.0, 2),
            )

        if "SELECT VERSION()" in upper:
            return QueryOutcome(
                query=query,
                columns=["VERSION()"],
                rows=[["8.0.36-0ubuntu0.22.04.1"]],
                affected_rows=0,
                error_code=None,
                error_message=None,
                summary_text="8.0.36-0ubuntu0.22.04.1",
                latency_ms=round((time.perf_counter() - started) * 1000.0, 2),
            )

        if "SELECT DATABASE()" in upper:
            return QueryOutcome(
                query=query,
                columns=["DATABASE()"],
                rows=[[self.current_db]],
                affected_rows=0,
                error_code=None,
                error_message=None,
                summary_text=self.current_db,
                latency_ms=round((time.perf_counter() - started) * 1000.0, 2),
            )

        from_match = re.search(r"\bFROM\s+`?([a-zA-Z0-9_]+)`?", query, re.IGNORECASE)
        if upper.startswith("SELECT") and from_match:
            table_name = from_match.group(1)
            table = self.databases.get(self.current_db, {}).get(table_name)
            if table:
                return QueryOutcome(
                    query=query,
                    columns=table["columns"],
                    rows=table["rows"],
                    affected_rows=0,
                    error_code=None,
                    error_message=None,
                    summary_text=f"{len(table['rows'])} row(s) in set from {table_name}",
                    latency_ms=round((time.perf_counter() - started) * 1000.0, 2),
                )
            return QueryOutcome(
                query=query,
                columns=None,
                rows=None,
                affected_rows=0,
                error_code=1146,
                error_message=f"Table '{self.current_db}.{table_name}' doesn't exist",
                summary_text=f"ERROR 1146: Table '{self.current_db}.{table_name}' doesn't exist",
                latency_ms=round((time.perf_counter() - started) * 1000.0, 2),
            )

        if upper.startswith(("INSERT ", "UPDATE ", "DELETE ")):
            return QueryOutcome(
                query=query,
                columns=None,
                rows=None,
                affected_rows=1,
                error_code=None,
                error_message=None,
                summary_text="Query OK, 1 row affected (synthetic)",
                latency_ms=round((time.perf_counter() - started) * 1000.0, 2),
            )

        return QueryOutcome(
            query=query,
            columns=None,
            rows=None,
            affected_rows=0,
            error_code=1064,
            error_message="You have an error in your SQL syntax",
            summary_text="ERROR 1064: You have an error in your SQL syntax",
            latency_ms=round((time.perf_counter() - started) * 1000.0, 2),
        )

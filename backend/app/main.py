"""
AlgoTrade FastAPI Reference Backend (for Docker Compose / Python deployment).
Integrates Pydantic validation, JWT auth, SQLAlchemy PostgreSQL ORM, and the
C++20 algorithm engine bridge (`engine_bridge.py`).
"""

import hashlib
import hmac
import os
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

import jwt
from fastapi import Depends, FastAPI, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field

from .engine_bridge import invoke_cpp_engine

app = FastAPI(
    title="AlgoTrade FastAPI Backend",
    version="1.0.0",
    description="Algorithmic Trading & Portfolio Backtesting API backed by C++20 STL engine and PostgreSQL.",
)

JWT_SECRET = os.environ.get("JWT_SECRET") or secrets.token_hex(32)
security = HTTPBearer(auto_error=False)


class PricePointIn(BaseModel):
    date: str
    open: float
    high: float
    low: float
    close: float
    volume: int = 0


class BacktestRequest(BaseModel):
    symbol: str = Field(..., min_length=1, max_length=10)
    strategy: str = Field(..., pattern="^(moving_average|mean_reversion|buy_and_hold)$")
    initialInvestment: float = Field(100000.0, gt=0)
    commissionRate: float = Field(0.001, ge=0, le=0.05)
    params: Dict[str, Any] = Field(default_factory=dict)
    prices: List[PricePointIn]


class SegmentQueryRequest(BaseModel):
    left: int = Field(..., ge=0)
    right: int = Field(..., ge=0)
    prices: List[PricePointIn]
    pointUpdate: Optional[Dict[str, Any]] = None


class KnapsackAssetIn(BaseModel):
    symbol: str
    name: str
    unitCost: float = Field(..., gt=0)
    expectedReturnPct: float
    volatility: float = 0.0


class OptimizeRequest(BaseModel):
    budget: float = Field(..., gt=0)
    assets: List[KnapsackAssetIn]


def create_access_token(subject: str) -> str:
    payload = {
        "sub": subject,
        "exp": datetime.now(timezone.utc) + timedelta(hours=24),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm="HS256")


def verify_bearer(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security),
) -> Dict[str, Any]:
    if not credentials:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing bearer token")
    try:
        return jwt.decode(credentials.credentials, JWT_SECRET, algorithms=["HS256"])
    except jwt.PyJWTError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token") from exc


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    digest = hashlib.scrypt(password.encode(), salt=salt.encode(), n=16384, r=8, p=1, dklen=64).hex()
    return f"{salt}:{digest}"


def verify_password(password: str, stored: str) -> bool:
    salt, expected = stored.split(":", 1)
    actual = hashlib.scrypt(password.encode(), salt=salt.encode(), n=16384, r=8, p=1, dklen=64).hex()
    return hmac.compare_digest(actual, expected)


@app.get("/api/health")
def health() -> Dict[str, Any]:
    return {"status": "ok", "runtime": "FastAPI", "engine": "C++20 STL"}


@app.post("/api/backtests/run")
def run_backtest(req: BacktestRequest) -> Dict[str, Any]:
    try:
        return invoke_cpp_engine(
            {
                "command": "backtest",
                "symbol": req.symbol,
                "strategy": req.strategy,
                "initialInvestment": req.initialInvestment,
                "commissionRate": req.commissionRate,
                "params": req.params,
                "prices": [p.model_dump() for p in req.prices],
            }
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/segment-query")
def segment_query(req: SegmentQueryRequest) -> Dict[str, Any]:
    if req.left > req.right:
        raise HTTPException(status_code=400, detail="left must be <= right")
    try:
        payload: Dict[str, Any] = {
            "command": "segment_query",
            "left": req.left,
            "right": req.right,
            "prices": [p.model_dump() for p in req.prices],
        }
        if req.pointUpdate:
            payload["pointUpdate"] = req.pointUpdate
        return invoke_cpp_engine(payload)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/optimizer/knapsack")
def optimize_portfolio(req: OptimizeRequest) -> Dict[str, Any]:
    try:
        return invoke_cpp_engine(
            {
                "command": "portfolio_optimize",
                "budget": req.budget,
                "assets": [a.model_dump() for a in req.assets],
            }
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

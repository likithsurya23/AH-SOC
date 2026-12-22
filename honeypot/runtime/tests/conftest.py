"""Pytest fixtures isolating all automated tests from the operational SQLite database."""

import os
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

import app.db.init_db as init_db_mod
import app.db.session as session_mod
from app.core.config import get_settings
from app.db.session import Base


@pytest.fixture(autouse=True, scope="session")
def isolated_test_database(tmp_path_factory):
    """Redirect SQLAlchemy engine and SessionLocal to a temporary per-session SQLite file."""
    test_db_path = tmp_path_factory.mktemp("ah_test_db") / "test_ah_server.db"
    test_db_url = f"sqlite:///{test_db_path.as_posix()}"

    test_engine = create_engine(
        test_db_url,
        connect_args={"check_same_thread": False},
        future=True,
    )
    TestSessionLocal = sessionmaker(
        autocommit=False,
        autoflush=False,
        bind=test_engine,
        future=True,
    )

    session_mod.engine = test_engine
    session_mod.SessionLocal = TestSessionLocal
    init_db_mod.engine = test_engine

    # Ensure modules that imported SessionLocal directly also use the test session
    import app.main as main_mod
    import app.modules.evaluation.service as eval_service_mod
    import app.modules.integration.sync_worker as sync_worker_mod
    import tests.test_soc_integration as soc_test_mod

    main_mod.SessionLocal = TestSessionLocal
    eval_service_mod.SessionLocal = TestSessionLocal
    sync_worker_mod.SessionLocal = TestSessionLocal
    soc_test_mod.SessionLocal = TestSessionLocal

    Base.metadata.create_all(bind=test_engine)
    os.environ.setdefault("SOC_SYNC_ENABLED", "false")
    get_settings.cache_clear()
    yield
    test_engine.dispose()

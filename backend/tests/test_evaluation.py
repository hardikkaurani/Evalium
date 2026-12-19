import pytest
from fastapi.testclient import TestClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.evaluation.prompts.engine import PromptEngine


def test_evaluation_metadata_endpoints(client: TestClient) -> None:
    """Verifies retrieval of registered providers, judges, and built-in rubrics metadata."""
    # 1. Retrieve Providers list
    response = client.get("/api/v1/evaluations/metadata/providers")
    assert response.status_code == 200
    res_data = response.json()
    assert res_data["success"] is True
    assert len(res_data["data"]) >= 6
    provider_keys = [p["key"] for p in res_data["data"]]
    assert "openai" in provider_keys
    assert "gemini" in provider_keys
    assert "claude" in provider_keys
    assert "nvidia" in provider_keys

    # 2. Retrieve Judges list
    response = client.get("/api/v1/evaluations/metadata/judges")
    assert response.status_code == 200
    res_data = response.json()
    assert res_data["success"] is True
    assert len(res_data["data"]) >= 4
    judge_keys = [j["key"] for j in res_data["data"]]
    assert "geval" in judge_keys
    assert "pairwise" in judge_keys
    assert "rubric" in judge_keys
    assert "reference" in judge_keys

    # 3. Retrieve Rubrics list
    response = client.get("/api/v1/evaluations/metadata/rubrics")
    assert response.status_code == 200
    res_data = response.json()
    assert res_data["success"] is True
    assert len(res_data["data"]) >= 10
    rubric_keys = [r["key"] for r in res_data["data"]]
    assert "correctness" in rubric_keys
    assert "faithfulness" in rubric_keys
    assert "coherence" in rubric_keys


def test_evaluation_crud_flow(client: TestClient) -> None:
    """Verifies creation, listing, retrieval, and deletion of evaluation configurations."""
    # 1. Create a Project first
    project_payload = {
        "name": "Evaluation Flow Project",
        "description": "Project supporting evaluation crud flow tests.",
    }
    project_response = client.post("/api/v1/projects", json=project_payload)
    assert project_response.status_code == 201
    project_id = project_response.json()["data"]["id"]

    # 2. Create Evaluation Configuration
    eval_payload = {
        "name": "LLM Response Correctness Eval",
        "description": "Runs factual checks against gold standard answers.",
        "project_id": project_id,
    }
    create_response = client.post("/api/v1/evaluations", json=eval_payload)
    assert create_response.status_code == 201
    create_res = create_response.json()
    assert create_res["success"] is True

    evaluation = create_res["data"]
    evaluation_id = evaluation["id"]
    assert evaluation["name"] == eval_payload["name"]
    assert evaluation["description"] == eval_payload["description"]
    assert evaluation["project_id"] == project_id

    # 3. List Evaluations for the Project
    list_response = client.get(
        f"/api/v1/evaluations?project_id={project_id}&page=1&page_size=10"
    )
    assert list_response.status_code == 200
    list_res = list_response.json()
    assert list_res["success"] is True
    assert len(list_res["data"]["items"]) >= 1
    assert list_res["data"]["items"][0]["id"] == evaluation_id
    assert list_res["data"]["meta"]["total_items"] == 1

    # 4. Get Evaluation Details
    get_response = client.get(f"/api/v1/evaluations/{evaluation_id}")
    assert get_response.status_code == 200
    get_res = get_response.json()
    assert get_res["success"] is True
    assert get_res["data"]["id"] == evaluation_id

    # 5. Delete Evaluation (Soft Delete)
    delete_response = client.delete(f"/api/v1/evaluations/{evaluation_id}")
    assert delete_response.status_code == 200
    assert delete_response.json()["success"] is True

    # 6. Verify soft-deleted item is not found
    get_deleted = client.get(f"/api/v1/evaluations/{evaluation_id}")
    assert get_deleted.status_code == 404


def test_batch_evaluation_execution(client: TestClient) -> None:
    """Verifies batch execution runs through validation, prompt construction, mock generation, and DB logs."""
    # 1. Create a Project
    project_payload = {
        "name": "Batch Eval Project",
        "description": "Project for batch evaluation runs.",
    }
    project_response = client.post("/api/v1/projects", json=project_payload)
    assert project_response.status_code == 201
    project_id = project_response.json()["data"]["id"]

    # 2. Trigger Batch Rubric-scoring evaluation (Mocked provider keys auto-trigger test output generation)
    batch_payload = {
        "project_id": project_id,
        "evaluation_name": "Test Batch Run",
        "evaluation_description": "Validates single rubric scoring flow.",
        "judge": "rubric",
        "provider": "mock",
        "test_cases": [
            {
                "input_prompt": "What is the capital of France?",
                "model_output": "The capital is Paris.",
                "reference": "Paris",
            },
            {
                "input_prompt": "Who wrote Romeo and Juliet?",
                "model_output": "It was written by William Shakespeare.",
                "reference": "William Shakespeare",
            },
        ],
        "configuration": {"temperature": 0.0, "threshold": 0.8, "timeout": 15.0},
    }

    response = client.post("/api/v1/evaluations/batch", json=batch_payload)
    assert response.status_code == 201
    res_data = response.json()
    assert res_data["success"] is True

    run = res_data["data"]
    assert run["status"] == "COMPLETED"
    assert run["judge"] == "rubric"
    assert run["provider"] == "mock"
    assert run["total_cases"] == 2
    assert run["completed_cases"] == 2
    assert run["aggregate_score"] is not None
    assert run["started_at"] is not None
    assert run["completed_at"] is not None


def test_batch_evaluation_validation_errors(client: TestClient) -> None:
    """Verifies that invalid batch evaluation requests are caught by validators and raise proper exceptions."""
    # Create a valid project first
    project_payload = {
        "name": "Validation Errors Project",
        "description": "Project for checking validation errors.",
    }
    project_response = client.post("/api/v1/projects", json=project_payload)
    assert project_response.status_code == 201
    project_id = project_response.json()["data"]["id"]

    # 1. Invalid provider
    payload = {
        "project_id": project_id,
        "evaluation_name": "Invalid Provider Run",
        "judge": "rubric",
        "provider": "unsupported-fake-provider",
        "test_cases": [{"input_prompt": "A", "model_output": "B"}],
    }
    response = client.post("/api/v1/evaluations/batch", json=payload)
    assert response.status_code == 400
    assert response.json()["data"]["code"] == "UnsupportedProviderException"

    # 2. Invalid judge
    payload = {
        "project_id": project_id,
        "evaluation_name": "Invalid Judge Run",
        "judge": "unsupported-fake-judge",
        "provider": "openai",
        "test_cases": [{"input_prompt": "A", "model_output": "B"}],
    }
    response = client.post("/api/v1/evaluations/batch", json=payload)
    assert response.status_code == 400
    assert response.json()["data"]["code"] == "UnsupportedJudgeException"

    # 3. Invalid Configuration (temperature too high)
    payload = {
        "project_id": project_id,
        "evaluation_name": "Invalid Config Run",
        "judge": "rubric",
        "provider": "openai",
        "test_cases": [{"input_prompt": "A", "model_output": "B"}],
        "configuration": {"temperature": 3.0},  # Invalid range (> 2.0)
    }
    response = client.post("/api/v1/evaluations/batch", json=payload)
    assert response.status_code == 400
    assert response.json()["data"]["code"] == "InvalidConfigException"


def test_prompt_engine_jinja2_template_validation() -> None:
    """Verifies that PromptEngine.validate_template catches syntax errors and register_template enforces valid syntax."""
    engine = PromptEngine()

    # 1. Valid template string
    valid_template = "Hello {{ user_name }}, welcome to {{ system_name }}!"
    is_valid, error = engine.validate_template(valid_template)
    assert is_valid is True
    assert error is None

    # 2. Invalid template string (unclosed variable tag)
    invalid_template = "Hello {{ user_name, welcome to system!"
    is_valid, error = engine.validate_template(invalid_template)
    assert is_valid is False
    assert error is not None
    assert "Template syntax error" in error

    # 3. Registering invalid template should raise ValueError
    with pytest.raises(ValueError, match="Invalid Jinja2 prompt template syntax"):
        engine.register_template("invalid_custom_prompt", invalid_template)

    # 4. Registering valid template should succeed
    engine.register_template("valid_custom_prompt", valid_template)
    rendered = engine.render(
        "valid_custom_prompt", user_name="User", system_name="EvalForge"
    )
    assert rendered == "Hello User, welcome to EvalForge!"


def test_evaluation_tenant_workspace_isolation(db_session: AsyncSession) -> None:
    """Verifies that GET and DELETE evaluations and list/batch creation enforce strict workspace isolation."""
    from unittest.mock import MagicMock

    from app.core.dependencies import get_current_api_key, get_db
    from app.main import app

    async def override_get_db():
        yield db_session

    app.dependency_overrides[get_db] = override_get_db

    ws_a_id = "11111111-1111-4111-a111-aaaaaaaaaaaa"
    ws_b_id = "22222222-2222-4222-b222-bbbbbbbbbbbb"

    key_tenant_a = MagicMock()
    key_tenant_a.id = "key_tenant_a"
    key_tenant_a.workspace_id = ws_a_id

    key_tenant_b = MagicMock()
    key_tenant_b.id = "key_tenant_b"
    key_tenant_b.workspace_id = ws_b_id

    # 1. Tenant A creates Project A and Evaluation A
    app.dependency_overrides[get_current_api_key] = lambda: key_tenant_a
    with TestClient(app) as client_a:
        res_proj_a = client_a.post(
            "/api/v1/projects", json={"name": "Eval Project A", "status": "active"}
        )
        assert res_proj_a.status_code == 201
        proj_a_id = res_proj_a.json()["data"]["id"]

        res_eval_a = client_a.post(
            "/api/v1/evaluations",
            json={
                "name": "Tenant A Evaluation",
                "description": "Private",
                "project_id": proj_a_id,
            },
        )
        assert res_eval_a.status_code == 201
        eval_a_id = res_eval_a.json()["data"]["id"]

        # 1. Tenant A GET own evaluation -> 200
        get_own = client_a.get(f"/api/v1/evaluations/{eval_a_id}")
        assert get_own.status_code == 200
        assert get_own.json()["data"]["id"] == eval_a_id

    # 2. Tenant B sets up Project B and attempts attacks against Tenant A Evaluation
    app.dependency_overrides[get_current_api_key] = lambda: key_tenant_b
    with TestClient(app) as client_b:
        res_proj_b = client_b.post(
            "/api/v1/projects", json={"name": "Eval Project B", "status": "active"}
        )
        assert res_proj_b.status_code == 201
        proj_b_id = res_proj_b.json()["data"]["id"]

        # 2. Tenant B GET Tenant A evaluation -> 404
        get_cross = client_b.get(f"/api/v1/evaluations/{eval_a_id}")
        assert get_cross.status_code == 404

        # 4. Tenant B DELETE Tenant A evaluation -> 404
        del_cross = client_b.delete(f"/api/v1/evaluations/{eval_a_id}")
        assert del_cross.status_code == 404

        # 7. Tenant B cannot manipulate project_id to create evaluation under Tenant A Project -> 404
        post_cross_project = client_b.post(
            "/api/v1/evaluations",
            json={"name": "Attacker Evaluation", "project_id": proj_a_id},
        )
        assert post_cross_project.status_code == 404

        # 8. Tenant B cannot manipulate workspace_id in payload to bypass authorization
        post_spoof = client_b.post(
            "/api/v1/evaluations",
            json={
                "name": "Spoofed Workspace Evaluation",
                "project_id": proj_b_id,
                "workspace_id": ws_a_id,
            },
        )
        assert post_spoof.status_code == 201
        eval_b_id = post_spoof.json()["data"]["id"]

        # 9. Evaluation LIST remains workspace scoped
        list_cross_proj = client_b.get(f"/api/v1/evaluations?project_id={proj_a_id}")
        assert list_cross_proj.status_code == 404

        list_own = client_b.get(f"/api/v1/evaluations?project_id={proj_b_id}")
        assert list_own.status_code == 200
        items_b = list_own.json()["data"]["items"]
        b_ids = [item["id"] for item in items_b]
        assert eval_b_id in b_ids
        assert eval_a_id not in b_ids

    # 5. Database State Verification: Verify Tenant A's evaluation is STILL INTACT and not deleted after Tenant B's DELETE attempt
    app.dependency_overrides[get_current_api_key] = lambda: key_tenant_a
    with TestClient(app) as client_a:
        get_intact = client_a.get(f"/api/v1/evaluations/{eval_a_id}")
        assert get_intact.status_code == 200

        # 3. Tenant A DELETE own evaluation -> success
        del_own = client_a.delete(f"/api/v1/evaluations/{eval_a_id}")
        assert del_own.status_code == 200

        # Verify soft deleted for Tenant A
        get_deleted = client_a.get(f"/api/v1/evaluations/{eval_a_id}")
        assert get_deleted.status_code == 404

    app.dependency_overrides.clear()

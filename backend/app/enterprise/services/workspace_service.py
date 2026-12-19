import uuid
from datetime import datetime, timezone

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select

from app.enterprise.exceptions import TenantAccessViolationException
from app.enterprise.models import Organization, Workspace


class WorkspaceService:
    """Manages workspaces (e.g. staging, prod, dev) under organizations with custom configuration."""

    async def create_workspace(
        self,
        db: AsyncSession,
        org_id: uuid.UUID | str,
        name: str,
        description: str | None = None,
    ) -> Workspace:
        org_uuid = (
            org_id if isinstance(org_id, uuid.UUID) else uuid.UUID(str(org_id).strip())
        )
        # Check if organization exists
        stmt = select(Organization).where(Organization.id == org_uuid)
        org_res = await db.execute(stmt)
        if not org_res.scalar_one_or_none():
            raise TenantAccessViolationException("Target organization does not exist.")

        workspace = Workspace(
            id=uuid.uuid4(),
            organization_id=org_uuid,
            name=name,
            description=description,
            created_at=datetime.now(timezone.utc).replace(tzinfo=None),
            updated_at=datetime.now(timezone.utc).replace(tzinfo=None),
        )
        db.add(workspace)
        await db.commit()
        await db.refresh(workspace)
        return workspace

    async def list_workspaces(
        self, db: AsyncSession, org_id: uuid.UUID | str
    ) -> list[Workspace]:
        org_uuid = (
            org_id if isinstance(org_id, uuid.UUID) else uuid.UUID(str(org_id).strip())
        )
        stmt = select(Workspace).where(Workspace.organization_id == org_uuid)
        res = await db.execute(stmt)
        return list(res.scalars().all())

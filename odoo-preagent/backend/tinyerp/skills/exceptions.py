"""
Custom domain exceptions for tinyerp Skill Management System.
"""


class SkillException(Exception):
    """Base exception for all skill system domain errors."""
    def __init__(self, message: str, status_code: int = 400, details: dict = None):
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.details = details or {}


class SkillNotFoundException(SkillException):
    """Raised when a requested skill ID does not exist."""
    def __init__(self, skill_id: str):
        super().__init__(f"Skill '{skill_id}' not found.", status_code=404, details={"skill_id": skill_id})


class SkillVersionNotFoundException(SkillException):
    """Raised when a specific version of a skill is not found."""
    def __init__(self, skill_id: str, version: int):
        super().__init__(
            f"Version {version} for skill '{skill_id}' not found.",
            status_code=404,
            details={"skill_id": skill_id, "version": version},
        )


class SkillComponentNotFoundException(SkillException):
    """Raised when a specific skill component is not found."""
    def __init__(self, component_id: str, version: int = None):
        msg = f"Component '{component_id}'" + (f" v{version}" if version else "") + " not found."
        super().__init__(msg, status_code=404, details={"component_id": component_id, "version": version})


class SkillValidationException(SkillException):
    """Raised when skill metadata or content fails validation."""
    def __init__(self, message: str, errors: list = None):
        super().__init__(message, status_code=422, details={"errors": errors or []})


class CircularDependencyException(SkillException):
    """Raised when circular dependency is detected in the dependency graph."""
    def __init__(self, cycle: list):
        super().__init__(
            f"Circular dependency cycle detected: {' -> '.join(cycle)}",
            status_code=422,
            details={"cycle": cycle},
        )


class MaxDependencyDepthExceededException(SkillException):
    """Raised when recursive dependency depth exceeds allowed ceiling."""
    def __init__(self, current_depth: int, max_depth: int):
        super().__init__(
            f"Dependency depth {current_depth} exceeded maximum limit {max_depth}.",
            status_code=422,
            details={"current_depth": current_depth, "max_depth": max_depth},
        )


class ContextBudgetExceededException(SkillException):
    """Raised when essential instructions cannot fit within context token budget."""
    def __init__(self, estimated_tokens: int, budget: int):
        super().__init__(
            f"Mandatory skill instructions ({estimated_tokens} tokens) exceed budget ({budget} tokens).",
            status_code=422,
            details={"estimated_tokens": estimated_tokens, "budget": budget},
        )


class ConcurrencyConflictException(SkillException):
    """Raised when an update conflicts with concurrent modification."""
    def __init__(self, message: str = "Concurrent modification conflict detected."):
        super().__init__(message, status_code=409)


class InvalidPublicationStateException(SkillException):
    """Raised when attempting to publish or rollback an invalid state."""
    def __init__(self, message: str):
        super().__init__(message, status_code=400)

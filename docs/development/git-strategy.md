# Git Strategy & Workflow - Syntact

This document defines our comprehensive Git strategy using the **Gitflow** branching model, including naming conventions, branching rules, pull request process, commit guidelines, and automated workflow integration to maintain a coherent and insightful repository history.

## Document Information

- **System**: Git Strategy & GitHub Actions Workflow Automation
- **Version**: 3.1
- **Date**: June 2026
- **Owner**: Development Team
- **Status**: Complete
- **Branching Model**: Gitflow
- **Integration**: GitHub Actions

> [!NOTE]
> **v3.1 (June 2026)** — Epic branches are now named `feature/epic.<n>.<name>` (previously
> `epic/epic.<n>.<name>`). This standardizes the epic-branch prefix under the `feature/` namespace,
> matching the `develop-story`/`create-branch` agent-skill tooling. Branch **semantics are unchanged**:
> epic branches are still created from `develop`, integrate their child story branches, and merge back
> to `develop`.

---

## Gitflow Branching Model

Gitflow is designed for projects that have a scheduled release cycle (e.g., v1.0, v1.1). It is stricter than the Feature Branch workflow and relies on two parallel long-running branches.

---

### 1. The Core Branches

These two branches exist permanently. They form the backbone of the repository.

#### **`main`**

| Attribute      | Description                                                                                              |
| -------------- | -------------------------------------------------------------------------------------------------------- |
| **Role**       | The official release history                                                                             |
| **Constraint** | This branch is **Production Ready** at all times                                                         |
| **Commits**    | Developers do not commit directly to `main`. It only receives merges from `release` or `hotfix` branches |
| **Tags**       | Every commit on `main` must be tagged with a version number                                              |

> [!CAUTION]
> Never commit directly to `main`. All changes must go through `release` or `hotfix` branches.

#### **`develop`**

| Attribute        | Description                                                                                            |
| ---------------- | ------------------------------------------------------------------------------------------------------ |
| **Role**         | The integration branch for features                                                                    |
| **Constraint**   | Contains the complete history of the project. This is where the code for the "next release" is built   |
| **Commits**      | Received from `feature` branches                                                                       |
| **Relationship** | When the code in `develop` is stable and ready for release, it is branched off into a `release` branch |

---

### 2. Supporting Branches

These branches are temporary; they are created for a specific purpose and deleted after merging.

#### **A. Epic Branches**

Epic branches serve as the integration and testing ground for a group of related user stories that belong to the same Epic.

| Attribute             | Description                                                                                                            |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| **Source**            | `develop`                                                                                                              |
| **Merge Target**      | `develop`                                                                                                              |
| **Naming Convention** | `feature/epic.<epic-number>.<epic-name>` (e.g., `feature/epic.174.contact-ui-integration`)                                    |
| **Constraint**        | Serves as the base branch and final integration point for all child story branches in that epic.                       |
| **Commits**           | Developers should not commit directly to an epic branch. It only receives merges from child story branches via PRs.    |

> [!IMPORTANT]
> An epic branch must first be created from the `develop` branch if it does not already exist.

**Examples**:
- `feature/epic.174.contact-ui-integration`
- `feature/epic.180.group-chat-payments`

---

#### **B. Feature & Story Branches**

Feature branches are split into three categories depending on the nature and structure of the work.

##### **1. Story Branches (Epic-Associated)**
Used to implement a single, specific user story that is part of a registered Epic.

| Attribute             | Description                                                                                                            |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| **Source**            | The corresponding **Epic branch** (e.g., `feature/epic.174.contact-ui-integration`)                                       |
| **Merge Target**      | The corresponding **Epic branch** (e.g., `feature/epic.174.contact-ui-integration`)                                       |
| **Naming Convention** | `feature/story.<epic>.<story>.<name>` (must match the story filename on disk, e.g., `feature/story.174.1.add-contact`) |

> [!CAUTION]
> **CRITICAL STANDARDS**:
> 1. Story branches **MUST NOT** be created directly from the `develop` branch.
> 2. Story branches **MUST NOT** merge directly into the `develop` branch.
> 3. You must checkout a story branch from its parent **Epic branch** (creating the epic branch first from `develop` if it doesn't already exist).
> 4. The story branch must first be merged into the **Epic branch** via Pull Request. Only when all stories in the epic are complete is the Epic branch merged into `develop`.

##### **2. Task Branches (Technical & Refactoring)**
Used for technical tasks, maintenance, infrastructure improvements, refactoring, and quality-audit tasks tracked by task documents (typically stored in `docs/development/tasks/`).

| Attribute             | Description                                                                                             |
| --------------------- | ------------------------------------------------------------------------------------------------------- |
| **Source**            | `develop`                                                                                               |
| **Merge Target**      | `develop`                                                                                               |
| **Naming Convention** | `feature/task.<id>.<name>` (must match the task ID and name, e.g., `feature/task.4.nx-audit`)           |

> [!NOTE]
> Task branches branch off `develop` generally, as they are focused on codebase-wide refactoring or infrastructure rather than Epic-specific feature integration.

##### **3. Standalone Feature Branches**
Used to develop isolated features that are not associated with any registered Epic.

| Attribute             | Description                                                                                                            |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| **Source**            | `develop`                                                                                                              |
| **Merge Target**      | `develop`                                                                                                              |
| **Naming Convention** | `feature/<feature-name>` (e.g., `feature/shopping-cart`)                                                               |

> [!IMPORTANT]
> Feature branches (story, task, or standalone) never interact directly with `main`.

**Examples**:
- `feature/story.180.3.quick-re-search-functionality` (Story branch, sourced from and merging to `feature/epic.180.group-chat-payments`)
- `feature/task.4.nx-audit` (Task branch, sourced from and merging to `develop`)
- `feature/user-authentication` (Standalone feature branch)

---

#### **C. Release Branches**

Used to prepare a new production release. This is a "code freeze" zone. No new features are added here, only bug fixes, documentation generation, and other release-oriented tasks.

| Attribute             | Description                           |
| --------------------- | ------------------------------------- |
| **Source**            | `develop`                             |
| **Merge Target**      | Both `main` **AND** `develop`         |
| **Naming Convention** | `release/vX.X` (e.g., `release/v1.2`) |

> [!IMPORTANT]
> - Merging into `main` triggers a version tag
> - Merging back into `develop` ensures any bug fixes made during the release process are saved for future development

---

#### **D. Hotfix Branches**

Used to patch critical bugs in production immediately, bypassing the standard release cycle.

| Attribute             | Description                                                    |
| --------------------- | -------------------------------------------------------------- |
| **Source**            | `main` (This is the critical difference from feature branches) |
| **Merge Target**      | Both `main` **AND** `develop`                                  |
| **Naming Convention** | `hotfix/vX.X.X` (e.g., `hotfix/v1.2.1`)                        |

> [!WARNING]
> Like release branches, merging a hotfix into `main` must trigger a tag. You must merge back to `develop` so the bug doesn't reappear in the next release.

---

#### **E. Additional Branch Types (Automated)**

For convenience and automation, additional branch types are supported:

| Branch Type  | Naming                   | Purpose               |
| ------------ | ------------------------ | --------------------- |
| **Fix**      | `fix/<description>`      | Regular bug fixes     |
| **Docs**     | `docs/<description>`     | Documentation updates |
| **Refactor** | `refactor/<description>` | Code refactoring      |
| **Test**     | `test/<description>`     | Testing improvements  |
| **Chore**    | `chore/<description>`    | Maintenance tasks     |
| **CI**       | `ci/<description>`       | CI/CD improvements    |

---

### 3. Workflow Lifecycle

#### **Phase 1A: Standalone Feature Development**

For isolated features or tasks that are not part of an Epic, developers work directly off `develop`.

```mermaid
graph LR
    A[develop] -->|checkout -b| B[feature/login]
    B -->|commits| B
    B -->|merge| A
    B -->|delete| X[Deleted]
```

1. Developer creates a branch from `develop`:
   ```bash
   git checkout -b feature/login develop
   ```
2. Work is committed to this branch.
3. When finished, the feature is merged back into `develop`.
4. The feature branch is deleted.

---

#### **Phase 1B: Epic & Story-Based Feature Development (Branching Standard)**

For features that are structured around a registered Epic, the development process follows a strict hierarchy. **Story branches must never be branched directly from or merged directly into `develop`.**

```mermaid
graph TD
    develop[develop branch] -->|1. Create Epic Branch| epic[feature/epic.180.group-chat-payments]
    epic -->|2a. Branch Story 1| story1[feature/story.180.1.input-validation]
    epic -->|2b. Branch Story 2| story2[feature/story.180.2.debounce-search]
    
    story1 -->|3a. Pull Request| epic
    story2 -->|3b. Pull Request| epic
    
    epic -->|4. Final Pull Request| develop
```

**Workflow Steps:**

1. **Create Epic branch from `develop`** (if it does not already exist):
   ```bash
   git checkout develop
   git pull origin develop
   git checkout -b feature/epic.180.group-chat-payments
   git push -u origin feature/epic.180.group-chat-payments
   ```

2. **Create Story branch from the Epic branch**:
   ```bash
   git checkout feature/epic.180.group-chat-payments
   git pull origin feature/epic.180.group-chat-payments
   git checkout -b feature/story.180.1.input-validation
   ```
   *(Repeat step 2 for other stories under this Epic as needed).*

3. **Work and commit changes** to the story branch.

4. **Merge the Story branch into the Epic branch** via a Pull Request (PR):
   - Target Branch of PR: `feature/epic.180.group-chat-payments`
   - Once reviewed and tests pass, the PR is merged into the Epic branch.

5. **Integrate Epic into `develop`**:
   - Once all child story branches are complete and merged into the Epic branch, open a final Pull Request.
   - Source Branch: `feature/epic.180.group-chat-payments`
   - Target Branch: `develop`
   - Once merged, the Epic branch is deleted from remote and local.

---

#### **Phase 2: The Release**

```mermaid
graph LR
    A[develop] -->|checkout -b| B[release/v1.0]
    B -->|bug fixes only| B
    B -->|merge + tag| C[main]
    B -->|merge| A
    B -->|delete| X[Deleted]
```

1. The team decides `develop` has enough features for v1.0.
2. A release branch is created:
   ```bash
   git checkout -b release/v1.0 develop
   ```
3. **Strict Rule:** No new features can be added. Only bug fixes and documentation.
4. Once stable, the release branch is merged into `main` and tagged `v1.0`.
5. The release branch is **also** merged back into `develop` (to capture those fixes).
6. The release branch is deleted.

---

#### **Phase 3: The Hotfix (Emergency)**

```mermaid
graph LR
    A[main] -->|checkout -b| B[hotfix/v1.0.1]
    B -->|fix| B
    B -->|merge + tag| A
    B -->|merge| C[develop]
    B -->|delete| X[Deleted]
```

1. A critical bug is found in v1.0.
2. A hotfix branch is created from the tag on `main`:
   ```bash
   git checkout -b hotfix/v1.0.1 main
   ```
3. The fix is implemented.
4. The branch is merged into `main` and tagged `v1.0.1`.
5. The branch is **also** merged into `develop`.
6. The hotfix branch is deleted.

---

### 4. Quick Reference Table

| Branch Type | Created From | Merges Into | Naming | Purpose |
| ----------- | ------------ | ----------- | ------ | ------- |
| **Epic** | `develop` | `develop` | `feature/epic.<number>.<name>` | Integration branch for a specific Epic |
| **Story** | **Epic branch** | **Epic branch** | `feature/story.<epic>.<story>.<name>` | Single user story implementation within an Epic (**NEVER branch from develop**) |
| **Task** | `develop` | `develop` | `feature/task.<id>.<name>` | Technical/refactoring task implementation |
| **Standalone Feature** | `develop` | `develop` | `feature/<name>` | Isolated feature not associated with an Epic |
| **Release** | `develop` | `main` & `develop` | `release/vX.X` | Release prep & bug fixes |
| **Hotfix** | `main` | `main` & `develop` | `hotfix/vX.X.X` | Emergency production bug fixes |

---

## Commit Message Convention

We follow the [Conventional Commits](https://www.conventionalcommits.org/) specification:

### Format

```
<type>(<scope>): <description>

[optional body]

[optional footer(s)]
```

### Types

- **feat**: New feature
- **fix**: Bug fix
- **docs**: Documentation changes
- **style**: Code style changes (formatting, missing semicolons, etc.)
- **refactor**: Code refactoring without feature changes
- **perf**: Performance improvements
- **test**: Adding or updating tests
- **chore**: Maintenance tasks, dependency updates
- **ci**: CI/CD configuration changes
- **build**: Build system or external dependency changes

### Examples

```
feat(auth): add JWT token refresh mechanism

fix(payment): resolve race condition in transaction processing

docs(api): update authentication endpoint documentation

refactor(user): extract validation logic to separate service

test(auth): add unit tests for password validation

chore(deps): update NestJS to version 10.2.0
```

### Scope Guidelines

- Use component/module names: `auth`, `user`, `payment`, `api`, `ui`
- Keep scopes consistent across the project
- Use lowercase and hyphens for multi-word scopes

---

## Pull Request Process

### PR Requirements

1. **Title Format**: Follow conventional commit format
   - `feat(auth): Add OAuth2 integration`
   - `fix(payment): Resolve transaction timeout issues`

2. **Description Template**:

   ```markdown
   ## Summary

   Brief description of changes and motivation.

   ## Changes

   - List of specific changes made
   - Another change item

   ## Testing

   - [ ] Unit tests added/updated
   - [ ] Integration tests pass
   - [ ] Manual testing completed

   ## Breaking Changes

   List any breaking changes (if applicable)

   ## Related Issues

   Closes #123
   ```

3. **Required Checks**:
   - [ ] All CI/CD checks pass
   - [ ] Code review approval from at least 1 team member
   - [ ] No merge conflicts
   - [ ] Branch is up to date with target branch

### Review Guidelines

#### For Reviewers

- Focus on code quality, security, and maintainability
- Check for proper test coverage
- Verify commit messages follow conventions
- Ensure documentation is updated if needed
- Test locally for complex changes

#### For Authors

- Keep PRs focused and reasonably sized (< 400 lines changed)
- Provide clear descriptions and context
- Respond to feedback promptly
- Update PR based on review comments

---

## Branch Protection Rules

### Main Branch

- Require pull request reviews before merging
- Require status checks to pass
- Require branches to be up to date before merging
- Restrict pushes that create merge commits
- Require signed commits

> [!CAUTION]
> Direct commits to `main` are prohibited. All changes must go through `release` or `hotfix` branches.

### Develop Branch

- Require pull request reviews before merging
- Require status checks to pass
- Allow force pushes for maintainers only

---

## Release Process

### 1. Create Release Branch

```bash
git checkout develop
git pull origin develop
git checkout -b release/v1.0.0
```

### 2. Prepare Release

- Update version numbers
- Update CHANGELOG.md
- Final testing and bug fixes

> [!NOTE]
> No new features are allowed during release preparation. Only bug fixes and documentation.

### 3. Merge to Main

```bash
git checkout main
git merge --no-ff release/v1.0.0
git tag -a v1.0.0 -m "Release version 1.0.0"
git push origin main --tags
```

### 4. Merge Back to Develop

```bash
git checkout develop
git merge --no-ff release/v1.0.0
git push origin develop
```

### 5. Clean Up

```bash
git branch -d release/v1.0.0
git push origin --delete release/v1.0.0
```

---

## Git Hooks & Automation

### Pre-commit Hooks

- Lint code formatting
- Run unit tests
- Validate commit message format
- Check for secrets/sensitive data

### Pre-push Hooks

- Run full test suite
- Build verification
- Security scans

---

## Best Practices

### General

- Keep commits atomic and focused
- Write descriptive commit messages
- Rebase feature branches before merging to keep history linear
- Use `git pull --rebase` to avoid unnecessary merge commits
- Delete merged branches promptly

### Security

- Never commit secrets, API keys, or passwords
- Use `.gitignore` to exclude sensitive files
- Sign commits when possible
- Review external dependencies carefully

### Collaboration

- Communicate changes that affect others
- Use draft PRs for work-in-progress
- Tag relevant team members in PR reviews
- Update documentation alongside code changes

---

## Troubleshooting Common Issues

### Merge Conflicts

```bash
# Pull latest changes
git pull origin main

# Resolve conflicts manually
# Then stage resolved files
git add .
git commit -m "resolve merge conflicts"
```

### Rewriting History (Use with Caution)

```bash
# Interactive rebase to squash commits
git rebase -i HEAD~3

# Force push to feature branch only
git push --force-with-lease origin feature/branch-name
```

### Emergency Rollback

```bash
# Create hotfix branch from last known good commit
git checkout -b hotfix/emergency-rollback <commit-hash>

# Or revert specific commits
git revert <commit-hash>
```

---

## GitHub Actions Workflow Automation

### Overview

The GitHub Actions Git Workflow Automation system provides comprehensive automated workflows for managing git operations, branch creation, PRD management, and documentation generation across the project.

### Core Components

#### 1. GitHub Actions Workflows

**Main Workflow**: `.github/workflows/git-workflow-automation.yml`

- Handles issue comment commands (`/create-branch`, `/create-docs`)
- Automated PRD discovery and semantic matching
- Branch creation with proper naming conventions
- Documentation template generation
- Pull request automation with comprehensive checklists

**PRD Selection Handler**: `.github/workflows/prd-selection-handler.yml`

- Processes PRD selection responses (`/merge-prds`)
- Updates existing PRDs or creates new ones
- Maintains PRD version history and cross-references
- Handles PRD merging and consolidation

#### 2. Issue Templates

**Feature Request**: `.github/ISSUE_TEMPLATE/feature-request.yml`

- Structured feature request form with automated workflow integration
- System impact assessment
- Acceptance criteria templates

**Bug Report**: `.github/ISSUE_TEMPLATE/bug-report.yml`

- Comprehensive bug reporting with severity assessment
- Automated fix workflow triggers
- Root cause analysis templates

**Documentation Request**: `.github/ISSUE_TEMPLATE/documentation-request.yml`

- Documentation type selection and audience targeting
- Integration with existing documentation structure
- Maintenance planning and format preferences

### Automated Commands

#### Issue Comment Commands

**`/create-branch <type> <description>`**

- Purpose: Create generic branch for any type of work
- Types: feature, fix, hotfix, docs, refactor, chore, test, ci
- Generated branch: `<type>/<description>`

**`/create-docs <type> <description>`**

- Purpose: Create documentation-focused branch with appropriate templates
- Types: api, user-guide, architecture, integration, troubleshooting

#### PRD Selection Commands

**`/merge-prds <numbers>`** - Create new PRD incorporating multiple existing PRDs

#### Local Integration Commands

**`/github-actions-integration <action> [options]`**

- `trigger-feature <description>` - Manually trigger GitHub Actions workflow

- `list-workflows` - Show available workflows and status
- `check-prd-status` - Monitor PRD system health

### Workflow Patterns

#### Standard Feature Development

1. Create GitHub issue using feature request template
2. Implement following story/task documentation
3. Use `/create-branch` to start work
4. Use `/commit-changes` and `/create-pr` to submit

#### Bug Fix Workflow

1. Create GitHub issue using bug report template or `/create-issue`
2. Use `/create-branch --hotfix` for production issues
3. Use `/create-branch` from issue document for regular bugs
4. Complete root cause analysis
5. Implement fix with regression tests

#### Issue Management Workflow (PR Review → Fix)

For issues discovered during PR reviews or ad-hoc work items that need tracking:

**Complete Pipeline:**

```mermaid
graph LR
    A[/create-issue] -->|Creates GH Issue + Doc| B[/create-branch]
    B -->|Creates fix branch| C[/commit-changes]
    C -->|Commits changes| D[/create-pr]
    D -->|Auto-closes issue| E[Done]
```

**Step-by-Step:**

1. **Identify Issue**: During PR review or development, identify a bug, improvement, or work item
2. **Create Issue**: Use `/create-issue` skill

   ```bash
   /create-issue story.180.3.quick-re-search.md \
     --title "Search debounce should be 300ms not 500ms" \
     --type enhancement \
     --from-pr 123
   ```

   - Creates GitHub Issue (e.g., `#45`)
   - Creates co-located document: `story.180.3.issue.1.debounce-timing.md`
   - Links them bidirectionally

3. **Start Work**: Create branch from issue document

   ```bash
   /create-branch story.180.3.issue.1.debounce-timing.md
   ```

   - Creates: `feature/story.180.3.issue.1.debounce-timing` (created off its parent Epic branch, e.g., `feature/epic.180.group-chat-payments`)

4. **Implement**: Make changes and commit

   ```bash
   /commit-changes
   ```

5. **Create PR**: Submit for review

   ```bash
   /create-pr
   ```

   - Opens PR to the parent Epic branch (e.g., `feature/epic.180.group-chat-payments`)
   - Includes `Closes #45` to auto-close the GitHub issue

**Issue Naming Conventions:**

| Type            | Pattern                                    | Example                                  |
| --------------- | ------------------------------------------ | ---------------------------------------- |
| **Story Issue** | `story.{epic}.{story}.issue.{n}.{name}.md` | `story.180.3.issue.1.debounce-timing.md` |
| **Task Issue**  | `task.{id}.issue.{n}.{name}.md`            | `task.4.issue.1.missing-config.md`       |

**Co-location:**

Issues are stored alongside their source story/task:

```
docs/prd/.../stories/story.180.3.quick-re-search/
├── story.180.3.quick-re-search.md
├── story.180.3.issue.1.debounce-timing.md    ← Issue from PR review
└── story.180.3.bug.1.search-crash.md         ← Bug from QA

docs/development/tasks/task.4.nx-audit/
├── task.4.nx-audit.md
├── task.4.issue.1.missing-config.md          ← Issue from PR review
└── task.4.bug.1.build-failure.md             ← Bug from QA
```

**Issue vs Bug:**

| Scenario                   | Use                  | Reason                               |
| -------------------------- | -------------------- | ------------------------------------ |
| Found during **PR review** | `/create-issue`      | Informal discovery, needs tracking   |
| Found during **formal QA** | `/create-bug-report` | QA workflow, severity classification |
| **Enhancement** request    | `/create-issue`      | Not a defect, new capability         |
| **Blocker/Major** defect   | `/create-bug-report` | Formal QA process required           |

### Security and Compliance

#### Automated Security Checks

- Implementation checklists enforce security requirements
- Security review checklist in PRDs

### Monitoring and Maintenance

#### Workflow Health Monitoring

```bash
# Check workflow status
/github-actions-integration list-workflows

# Monitor PRD system health
/github-actions-integration check-prd-status
```

#### PRD System Maintenance

- Regular review of generated PRDs for completeness
- Validation of PRD cross-references and links
- Periodic cleanup of outdated or duplicate PRDs

---

## Tools & Integration

- **Git GUI**: Recommended tools include GitKraken, SourceTree, or VS Code Git integration
- **CI/CD**: GitHub Actions for automated testing and deployment
- **Code Review**: GitHub Pull Requests with required reviews
- **Release Management**: Automated releases with semantic versioning
- **Automation**: GitHub Actions workflows for branch creation and PRD management
- **AI Integration**: Agent skills for strategic planning and development guidance

---

## Monitoring & Metrics

Track repository health through:

- Pull request merge time
- Code review response time
- Build success rates
- Test coverage trends
- Commit frequency and patterns

---

## Troubleshooting Automated Workflows

### Common Issues

**Workflow Not Triggering**:

- Verify comment syntax matches exact command format
- Ensure user has appropriate repository permissions
- Check GitHub Actions workflow status and logs

**PRD Discovery Not Finding Relevant PRDs**:

- Review keyword matching in workflow logs
- Consider updating PRD content with better keywords
- Use manual PRD selection if automatic discovery fails

**Branch Creation Failures**:

- Check branch naming for conflicts
- Verify base branch (develop) is accessible
- Review repository permissions and protection rules

### Error Recovery

**Failed Workflow Runs**:

- Review workflow logs in GitHub Actions tab
- Re-trigger workflows using manual dispatch if needed
- Use local integration commands as fallback

**Incomplete PRD Generation**:

- Manually complete PRD templates using established patterns
- Reference existing PRDs for structure and content examples
- Update templates based on common missing sections

---

## Best Practices for Automated Workflows

### Command Usage

**Feature Creation**:

- Use descriptive, specific feature descriptions
- Include context about user needs and business value
- Reference related systems and integration points

**PRD Management**:

- Review existing PRDs before creating new ones
- Use merge functionality for related features
- Maintain consistent PRD structure and quality

**Documentation Creation**:

- Specify target audience and documentation type
- Include examples and code snippets where applicable
- Plan for ongoing maintenance and updates

### Integration Workflows

**Local + Cloud Development**:

- Use local commands for analysis and planning
- Leverage cloud automation for execution and tracking
- Maintain synchronization between environments

---

## Future Enhancements

### Planned Improvements

**Enhanced PRD Discovery**:

- Implement AI-powered semantic analysis
- Add support for technical specification matching
- Include user story similarity detection

**Advanced Workflow Integration**:

- Real-time agent skill coordination
- Automated technical specification generation
- Integration with external project management tools

**Quality Automation**:

- Automated PRD quality scoring
- Generated code review checklists
- Compliance validation automation

---

## Related Documentation

- [Documentation Standards](documentation-standards.md) — doc-tree structure, file naming, and frontmatter rules
- [Naming Conventions](naming-conventions.md) — document and artifact naming patterns

---

This comprehensive git strategy follows the **Gitflow** branching model and should be reviewed and updated quarterly or as the team and project evolve.

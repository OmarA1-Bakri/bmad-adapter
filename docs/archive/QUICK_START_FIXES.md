# Quick Start: Fix Critical Issues

**Current Status**: 60% Phase 1 Complete (Work Critic Assessment)
**Priority**: Fix 6 CRITICAL blockers immediately

---

## 🔴 CRITICAL Issues - Fix These First

### 1. AgentDef Type Conflict (Day 1 - 8 hours)

**Problem**: Two incompatible definitions
**Fix**: Use types.ts as source of truth, remove from agent-registry.ts

```bash
# Quick fix script
1. Edit types.ts - Add loadedAt: Date to AgentDef (line 549)
2. Edit agent-registry.ts - Delete lines 23-43, import from types.ts
3. Update createAgentDef method to spread Agent fields
4. npm run build - verify compilation
```

---

### 2. MenuItem YAML Parsing (Day 2 - 8 hours)

**Problem**: TypeScript expects `kind` but YAML doesn't have it
**Fix**: Create parseMenuItem() to infer kind

```typescript
// Add to types.ts
export function parseMenuItem(raw: unknown): MenuItem {
  const item = raw as Record<string, unknown>;

  // Infer kind from which handler exists
  if (item.workflow) return { kind: 'workflow', ...base, workflow: item.workflow };
  if (item.exec) return { kind: 'exec', ...base, exec: item.exec };
  if (item.action) return { kind: 'action', ...base, action: item.action };
  if (item['validate-workflow']) return { kind: 'validate-workflow', ...base };

  throw new SchemaError('Menu item needs one handler');
}
```

---

### 3-5. Fix Dangerous Stubs (Day 3 - 8 hours)

**Problem**: Methods return fake success instead of throwing errors
**Fix**: Add NotImplementedError and throw it

```typescript
// Add to types.ts
export class NotImplementedError extends BMADError {
  constructor(method: string, reason?: string) {
    super(`Method '${method}' not implemented${reason ? ': ' + reason : ''}`, 'NOT_IMPLEMENTED');
  }
}

// Update adapter.ts - initialize()
async initialize(): Promise<void> {
  throw new NotImplementedError('initialize', 'See PHASE_1_COMPLETION_PLAN.md Week 2');
}

// Update adapter.ts - planExecution()
async planExecution(...): Promise<ExecutionPlan> {
  throw new NotImplementedError('planExecution', 'See Week 2-3 tasks');
}

// Update adapter.ts - executeWorkflow()
async executeWorkflow(...): Promise<ExecutionResult> {
  throw new NotImplementedError('executeWorkflow', 'See Phase 3 plan');
}
```

---

### 6. Document Sugar Integration Scope (Day 4 - 4 hours)

**Problem**: No integration exists
**Fix**: Clarify Phase 1 scope, mark Sugar integration as Phase 4

```markdown
# Phase 1 Scope: BMAD Adapter Only
# Phase 4 Scope: Plugin Sugar Integration (future)

Update package.json version to "0.6.0" to reflect honest status
```

---

## 🟠 MAJOR Issue - Fix After Critical

### Customization Merge (Day 4 - 4 hours)

**Problem**: Creates duplicate menu items, doesn't deep merge persona

```typescript
// Fix menu merge - Replace duplicates, append new
if (customize.menu) {
  const baseTriggers = new Map(
    (merged.menu || []).map(item => [item.trigger, item])
  );
  for (const customItem of customize.menu) {
    baseTriggers.set(customItem.trigger, customItem); // Replace on duplicate
  }
  merged.menu = Array.from(baseTriggers.values());
}

// Fix persona merge - Deep merge instead of replace
if (customize.persona) {
  merged.persona = {
    role: customize.persona.role || base.persona.role,
    identity: customize.persona.identity || base.persona.identity,
    communication_style: customize.persona.communication_style || base.persona.communication_style,
    principles: customize.persona.principles || base.persona.principles,
  };
}
```

---

## ✅ Quick Win: Write Basic Tests (Day 5 - 8 hours)

```bash
mkdir -p tests/adapters/bmad
mkdir -p tests/fixtures

# Create tests/adapters/bmad/type-guards.test.ts
# Create tests/adapters/bmad/manifest-loader.test.ts
# Create tests/adapters/bmad/agent-registry.test.ts

npm test -- --coverage
# Target: 30% coverage on critical paths
```

---

## 📋 Week 1 Checklist

- [ ] Day 1: Fix AgentDef type conflict
- [ ] Day 2: Fix MenuItem YAML parsing
- [ ] Day 3: Fix dangerous stubs (throw NotImplementedError)
- [ ] Day 4: Fix customization merge + document scope
- [ ] Day 5: Write basic test suite (30% coverage)

**Week 1 Goal**: Code is honest about what works/doesn't work

---

## 🎯 After Week 1

Your adapter will:
- ✅ Have no type conflicts
- ✅ Parse real BMAD YAML correctly
- ✅ Fail loudly when unimplemented methods are called
- ✅ Have correct customization merge
- ✅ Have 30% test coverage on critical paths

This is a **stable foundation** to build on in Weeks 2-4.

---

## 📚 Full Plan

See `PHASE_1_COMPLETION_PLAN.md` for:
- Week 2: Implement initialize(), discovery, track selection
- Week 3: 90% test coverage, cross-platform support
- Week 4: Acceptance tests, final certification

---

## 🚀 Quick Commands

```bash
# Run after each fix
npm run build          # Verify compilation
npm test              # Run tests
npm run test:coverage # Check coverage

# After Week 1
git commit -m "Week 1 complete: All CRITICAL issues fixed"
git tag v0.7.0-week1
```

---

## ❓ FAQ

**Q: Can I skip the tests?**
A: NO. 0% coverage is why work-critic scored us at 60%. Tests are mandatory.

**Q: Can I proceed to Phase 2 now?**
A: NO. Complete all Week 1 fixes first. Phase 2 requires working initialize().

**Q: What if I don't have a real BMAD installation?**
A: Week 1 doesn't need it. Week 2 does. Find one or create test fixtures.

**Q: The plan says 4 weeks. Can I do it faster?**
A: Week 1 fixes are 40 hours. You can compress if you work full-time.

---

## 📞 Support

- Full plan: `PHASE_1_COMPLETION_PLAN.md`
- Critical issues: `CRITICAL_FIXES_REQUIRED.md`
- Work critic review: See conversation history

**Start with Week 1. Don't skip ahead.**

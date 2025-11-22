# Kieran TypeScript Review - Fix Tracking

## Review Summary
- **Type Safety**: 6/10 → Target: 9/10
- **Overall**: Not production-ready yet
- **Blocking Issues**: 4 critical items

---

## CRITICAL Issues (MUST FIX - Blocking)

### ✅ 1. Dangerous `unknown` Types
**Status**: READY TO FIX
**Files**: `types.ts` lines 212, 258-263, 270
**Impact**: Core type safety violation

**Action Items**:
- [ ] Define `TechDecision` interface
- [ ] Define `TechSpec` interface
- [ ] Define `NFRState` and sub-interfaces (`PerformanceRequirements`, `SecurityRequirements`, `ScalabilityRequirements`)
- [ ] Define `ProjectMeta`, `CurrentStory`, `WorkflowState` interfaces
- [ ] Remove `[key: string]: unknown` from `ExecutionContext`
- [ ] Add `extensions?: Record<string, unknown>` if extensibility needed

### ✅ 2. MenuItem Handler Validation Impossible
**Status**: READY TO FIX
**Files**: `types.ts` lines 82-104
**Impact**: Can't enforce "one handler required" rule

**Action Items**:
- [ ] Create discriminated union: `MenuItem = WorkflowMenuItem | ExecMenuItem | ActionMenuItem | ValidateWorkflowMenuItem`
- [ ] Add `kind` discriminator field
- [ ] Create `BaseMenuItem` interface
- [ ] Update all MenuItem usages

### ✅ 3. Error Classes Missing Stack Trace
**Status**: READY TO FIX
**Files**: `types.ts` lines 406-454
**Impact**: Debugging will be harder

**Action Items**:
- [ ] Add `Error.captureStackTrace` to all error constructors
- [ ] Add `Object.setPrototypeOf` for prototype chain
- [ ] Make error parameters `readonly`
- [ ] Test error instances

### ✅ 4. Weak Type Guards
**Status**: READY TO FIX
**Files**: `types.ts` lines 463-483
**Impact**: False positives in validation

**Action Items**:
- [ ] Strengthen `isAgentYAML` to check nested structure
- [ ] Strengthen `isWorkflowYAML` to check nested structure
- [ ] Strengthen `isCustomizeYAML`
- [ ] Consider adding Zod for runtime validation
- [ ] Add tests for type guards

---

## MAJOR Issues (Should Fix - High Priority)

### 5. Missing readonly Modifiers
**Status**: TODO
**Impact**: Accidental mutations possible

**Fields to fix**:
- [ ] `principles: readonly string[]`
- [ ] `critical_actions?: readonly string[]`
- [ ] `prompts?: readonly AgentPrompt[]`
- [ ] `menu?: readonly MenuItem[]`
- [ ] All arrays in interfaces

### 6. Namespace Usage is Dated
**Status**: TODO
**Impact**: Poor tree-shaking, harder to test

**Action Items**:
- [ ] Convert `TypeGuards` namespace to regular exports
- [ ] Convert `ValidationConstants` to const objects
- [ ] Convert `PathHelpers` to regular exports

### 7. String Literal Duplication
**Status**: TODO
**Impact**: Maintenance burden

**Action Items**:
- [ ] Use `as const` for TRACKS array
- [ ] Derive Track type: `typeof TRACKS[number]`
- [ ] Same for PHASES

### 8. WorkflowYAML template Field Unclear
**Status**: TODO
**Impact**: Confusing API

**Action Items**:
- [ ] Add JSDoc explaining string vs boolean
- [ ] OR: Use discriminated union

### 9. Path Helpers Don't Validate
**Status**: TODO
**Impact**: Security risk (path traversal)

**Action Items**:
- [ ] Add validation to `getAgentPath`
- [ ] Add validation to other path helpers
- [ ] OR: Use branded types

---

## MODERATE Issues (Nice to Have)

### 10-20. See full Kieran review
Deferred to Phase 2 improvements

---

## Fix Order (Sequential)

1. **CRITICAL #1** - Fix `unknown` types (biggest impact)
2. **CRITICAL #2** - MenuItem discriminated union
3. **CRITICAL #3** - Error classes
4. **CRITICAL #4** - Type guards
5. **MAJOR #5** - Add readonly
6. **MAJOR #6** - Remove namespaces
7. **MAJOR #7** - Fix duplication
8. Kieran review round 2

---

## Testing Strategy

After each fix:
1. Run `npm run build` - must compile
2. Run type checks - no errors
3. Update tests if needed
4. Commit atomic change

After all CRITICAL fixes:
- Request Kieran review round 2
- Aim for 9/10 type safety score

---

## Notes

- These fixes will improve type safety from 6/10 to ~9/10
- Focus on CRITICAL first - they're blocking
- MAJOR issues can be done incrementally
- MODERATE issues are polish for Phase 2

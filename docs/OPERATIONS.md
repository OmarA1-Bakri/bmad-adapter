# BMAD Adapter - Production Operations Guide

## Table of Contents

1. [Deployment Procedures](#deployment-procedures)
2. [Configuration Management](#configuration-management)
3. [Monitoring Setup](#monitoring-setup)
4. [Health Checks](#health-checks)
5. [Troubleshooting Guide](#troubleshooting-guide)
6. [Disaster Recovery](#disaster-recovery)
7. [Performance Optimization](#performance-optimization)
8. [Security Operations](#security-operations)
9. [Capacity Planning](#capacity-planning)
10. [Maintenance Procedures](#maintenance-procedures)

---

## Deployment Procedures

### Pre-Deployment Checklist

- [ ] All tests passing (393 tests)
- [ ] Code coverage ≥ 95% on core files
- [ ] Security audit completed
- [ ] Performance benchmarks validated
- [ ] Dependencies updated and audited
- [ ] Environment variables configured
- [ ] Monitoring dashboards deployed
- [ ] Alert rules configured
- [ ] Backup procedures tested
- [ ] Rollback plan documented

### Deployment Steps

#### 1. Staging Deployment

```bash
# 1. Clone repository
git clone <repository-url>
cd bmad-mad-claude-code-plugin

# 2. Install dependencies
npm ci

# 3. Run tests
npm test

# 4. Build TypeScript
npm run build

# 5. Set environment variables
export NODE_ENV=staging
export LOG_LEVEL=debug
export METRICS_ENABLED=true

# 6. Deploy to staging
npm run deploy:staging
```

#### 2. Staging Validation

```bash
# Run smoke tests
npm run test:smoke

# Run integration tests
npm run test:integration

# Run performance tests
npm run test:performance

# Verify metrics are being collected
curl http://localhost:9090/metrics

# Check health endpoint
curl http://localhost:9090/health
```

#### 3. Production Deployment

**Blue-Green Deployment Strategy**:

```bash
# 1. Deploy to green environment
npm run deploy:green

# 2. Run health checks on green
curl http://green.example.com/health

# 3. Switch traffic to green (10% → 50% → 100%)
npm run traffic:green:10
# Monitor for 1 hour
npm run traffic:green:50
# Monitor for 1 hour
npm run traffic:green:100

# 4. Mark blue as standby
npm run standby:blue
```

**Canary Deployment Strategy**:

```bash
# 1. Deploy canary (1% of traffic)
npm run deploy:canary

# 2. Monitor metrics for 24 hours
# - Error rates should be < 0.1%
# - Latency P95 should be < 100ms
# - No memory leaks

# 3. Gradually increase canary traffic
npm run canary:10   # 10% traffic
npm run canary:50   # 50% traffic
npm run canary:100  # Full rollout
```

### Post-Deployment Validation

```bash
# 1. Verify initialization
curl -X POST http://api.example.com/bmad/initialize

# 2. Test agent lookup
curl http://api.example.com/bmad/agents/bmm/pm

# 3. Test workflow search
curl http://api.example.com/bmad/workflows?track=enterprise

# 4. Check metrics
curl http://api.example.com/metrics | grep bmad_

# 5. Verify logs
tail -f /var/log/bmad/app.log | grep -i error
```

### Rollback Procedures

**Immediate Rollback Triggers**:
- Error rate > 1%
- P95 latency > 500ms
- Memory leak detected
- Security vulnerability discovered
- Data corruption detected

**Rollback Steps**:

```bash
# 1. Switch traffic back to previous version
npm run traffic:previous:100

# 2. Verify rollback successful
curl http://api.example.com/health

# 3. Document rollback reason
echo "Rollback due to: <reason>" >> /var/log/deployments/rollback.log

# 4. Create incident report
npm run incident:create -- --type rollback
```

---

## Configuration Management

### Environment Variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `BMAD_ROOT_PATH` | Yes | - | Root path to BMAD installation |
| `NODE_ENV` | No | `production` | Environment (development/staging/production) |
| `LOG_LEVEL` | No | `info` | Logging level (error/warn/info/debug) |
| `LOGGING_ENABLED` | No | `true` | Enable/disable logging |
| `METRICS_ENABLED` | No | `true` | Enable/disable metrics collection |
| `ENABLE_CIRCUIT_BREAKERS` | No | `false` | Enable circuit breakers |
| `ENABLE_RETRY` | No | `true` | Enable retry logic |
| `MAX_RETRIES` | No | `3` | Maximum retry attempts |
| `LRU_CACHE_MAX_SIZE` | No | `50` | LRU cache size for agents |
| `LRU_CACHE_TTL` | No | - | TTL for cached agents (ms) |
| `INITIALIZATION_TIMEOUT` | No | `30000` | Initialization timeout (ms) |
| `MAX_FILE_SIZE` | No | `5242880` | Max YAML file size (5MB) |
| `MAX_DEPTH` | No | `20` | Max YAML nesting depth |
| `MAX_ARRAY_LENGTH` | No | `1000` | Max YAML array length |

### Configuration Files

**config/production.json**:
```json
{
  "rootPath": "/opt/bmad",
  "enableCircuitBreakers": true,
  "enableRetry": true,
  "maxRetries": 3,
  "lruCacheMaxSize": 100,
  "initializationTimeout": 60000,
  "logging": {
    "level": "info",
    "pretty": false
  },
  "metrics": {
    "enabled": true,
    "prefix": "bmad_",
    "collectDefaultMetrics": true
  }
}
```

### Security Configuration

**Secrets Management**:
- Store secrets in environment-specific vaults (AWS Secrets Manager, HashiCorp Vault)
- Never commit secrets to version control
- Rotate secrets every 90 days
- Use least-privilege access controls

**Access Control**:
- Restrict BMAD root path to read-only for application user
- Limit file system access to necessary directories only
- Use principle of least privilege for all operations

---

## Monitoring Setup

### Required Tools

1. **Prometheus** - Metrics collection
2. **Grafana** - Visualization
3. **Alertmanager** - Alert routing
4. **ELK Stack** - Log aggregation (optional)

### Prometheus Configuration

**prometheus.yml**:
```yaml
global:
  scrape_interval: 15s
  evaluation_interval: 15s

scrape_configs:
  - job_name: 'bmad-adapter'
    static_configs:
      - targets: ['localhost:9090']
    metrics_path: '/metrics'
```

### Grafana Dashboard Setup

1. Import dashboard from `dashboards/grafana/bmad-overview.json`
2. Configure data source: Prometheus
3. Set refresh interval: 30s
4. Enable alerting in Grafana

### Key Metrics to Monitor

**Performance Metrics**:
- `bmad_adapter_initialization_duration_ms` - Initialization time
- `bmad_agent_lookup_duration_ms` - Agent lookup latency
- `bmad_workflow_lookup_duration_ms` - Workflow lookup latency
- `bmad_agent_cache_hits_total` / `bmad_agent_cache_lookups_total` - Cache hit ratio

**Error Metrics**:
- `bmad_adapter_errors_total` - Total errors by type
- `bmad_agent_customization_failure_total` - Customization failures
- `bmad_manifest_load_failure_total` - YAML loading failures

**Resource Metrics**:
- `bmad_agent_cache_size` - Current cache size
- `bmad_agent_lru_cache_size` - LRU cache size
- `process_resident_memory_bytes` - Memory usage
- `nodejs_eventloop_lag_seconds` - Event loop lag

### Alert Configuration

**Critical Alerts** (Page on-call):
- Error rate > 1% for 5 minutes
- P95 latency > 500ms for 10 minutes
- Memory usage > 90% for 5 minutes
- Initialization failures > 3 in 10 minutes

**Warning Alerts** (Slack notification):
- Cache hit rate < 80% for 30 minutes
- P95 latency > 200ms for 30 minutes
- Memory usage > 75% for 15 minutes
- Event loop lag > 100ms for 10 minutes

**Example Alertmanager Rule**:
```yaml
groups:
  - name: bmad_alerts
    rules:
      - alert: HighErrorRate
        expr: rate(bmad_adapter_errors_total[5m]) > 0.01
        for: 5m
        labels:
          severity: critical
        annotations:
          summary: "High error rate detected"
          description: "Error rate is {{ $value | humanizePercentage }} over last 5 minutes"
```

---

## Health Checks

### Liveness Probe

**Purpose**: Is the service running?

**Endpoint**: `GET /health/live`

**Expected Response**:
```json
{
  "status": "ok",
  "timestamp": 1700000000000
}
```

**Kubernetes Configuration**:
```yaml
livenessProbe:
  httpGet:
    path: /health/live
    port: 9090
  initialDelaySeconds: 30
  periodSeconds: 10
  timeoutSeconds: 5
  failureThreshold: 3
```

### Readiness Probe

**Purpose**: Is the service ready to handle traffic?

**Endpoint**: `GET /health/ready`

**Expected Response**:
```json
{
  "status": "ready",
  "initialized": true,
  "degraded": false,
  "components": {
    "agentRegistry": "healthy",
    "workflowRegistry": "healthy",
    "manifestLoader": "healthy"
  },
  "stats": {
    "totalAgents": 150,
    "totalWorkflows": 45,
    "cacheSize": 50
  }
}
```

**Kubernetes Configuration**:
```yaml
readinessProbe:
  httpGet:
    path: /health/ready
    port: 9090
  initialDelaySeconds: 45
  periodSeconds: 5
  timeoutSeconds: 3
  failureThreshold: 2
```

### Manual Health Check

```bash
#!/bin/bash
# health-check.sh

# Check liveness
if curl -sf http://localhost:9090/health/live > /dev/null; then
  echo "✓ Service is alive"
else
  echo "✗ Service is not responding"
  exit 1
fi

# Check readiness
READY=$(curl -sf http://localhost:9090/health/ready | jq -r '.status')
if [ "$READY" = "ready" ]; then
  echo "✓ Service is ready"
else
  echo "✗ Service is not ready"
  exit 1
fi

# Check metrics endpoint
if curl -sf http://localhost:9090/metrics | grep -q bmad_; then
  echo "✓ Metrics are being collected"
else
  echo "✗ Metrics endpoint not working"
  exit 1
fi

echo "All health checks passed ✓"
```

---

## Troubleshooting Guide

### Common Issues and Solutions

#### Issue: Slow Initialization (>30s)

**Symptoms**:
- `bmad_adapter_initialization_duration_ms` > 30000
- Timeout errors during initialization

**Diagnosis**:
```bash
# Check number of agents/workflows
ls -la $BMAD_ROOT_PATH/src/modules/*/agents/*.yaml | wc -l
ls -la $BMAD_ROOT_PATH/src/modules/*/workflows/*.yaml | wc -l

# Check file sizes
find $BMAD_ROOT_PATH -name "*.yaml" -exec du -h {} \; | sort -rh | head -20

# Enable debug logging
export LOG_LEVEL=debug
npm start 2>&1 | grep initialization
```

**Solutions**:
1. Increase `INITIALIZATION_TIMEOUT` to 60000ms
2. Enable lazy loading for workflows (default)
3. Reduce number of agents/workflows
4. Check for slow disk I/O

#### Issue: High Memory Usage

**Symptoms**:
- `process_resident_memory_bytes` increasing over time
- Out of memory errors

**Diagnosis**:
```bash
# Check cache sizes
curl http://localhost:9090/metrics | grep cache_size

# Check for memory leaks
node --expose-gc --inspect app.js
# Then use Chrome DevTools to capture heap snapshots

# Run memory leak test
npm run test:memory
```

**Solutions**:
1. Reduce `LRU_CACHE_MAX_SIZE` from 50 to 25
2. Add `LRU_CACHE_TTL` to expire old entries
3. Clear cache periodically: `POST /admin/cache/clear`
4. Check for circular references in code

#### Issue: Low Cache Hit Rate (<80%)

**Symptoms**:
- `bmad_agent_cache_hits_total` / `bmad_agent_cache_lookups_total` < 0.8
- Slow agent lookups

**Diagnosis**:
```bash
# Check cache metrics
curl http://localhost:9090/metrics | grep cache

# Monitor cache evictions
watch -n 1 'curl -s http://localhost:9090/metrics | grep bmad_agent_lru_cache_size'
```

**Solutions**:
1. Increase `LRU_CACHE_MAX_SIZE` to 100 or 200
2. Analyze access patterns: which agents are accessed most?
3. Pre-warm cache on initialization
4. Consider different caching strategy

#### Issue: Path Traversal Security Alert

**Symptoms**:
- SecurityError thrown with "path traversal detected"
- Suspicious agent/workflow requests

**Diagnosis**:
```bash
# Check logs for security errors
grep -i "securityerror" /var/log/bmad/app.log

# Check attempted paths
grep -i "path traversal" /var/log/bmad/app.log | jq '.context.module, .context.agentName'
```

**Solutions**:
1. This is expected behavior - security feature working correctly
2. Validate input is not using `../` or absolute paths
3. Check client code for malformed requests
4. Add input validation on client side

#### Issue: YAML Bomb Attack

**Symptoms**:
- SchemaError with "YAML file exceeds size limit"
- High CPU during YAML parsing
- Out of memory errors

**Diagnosis**:
```bash
# Check YAML file sizes
find $BMAD_ROOT_PATH -name "*.yaml" -exec du -h {} \; | grep -E '[0-9]+M'

# Check YAML structure
yamllint $BMAD_ROOT_PATH/src/modules/*/agents/*.yaml
```

**Solutions**:
1. This is expected behavior - security feature working correctly
2. Reduce YAML file sizes to < 5MB
3. Simplify deeply nested structures
4. Split large arrays into multiple files

#### Issue: Circuit Breaker Open

**Symptoms**:
- "Circuit breaker is OPEN" errors
- Cascading failures

**Diagnosis**:
```bash
# Check circuit breaker state
curl http://localhost:9090/admin/circuit-breakers

# Check error rates
curl http://localhost:9090/metrics | grep _failure_total
```

**Solutions**:
1. Wait for reset timeout (60 seconds)
2. Fix underlying issue causing failures
3. Manually reset circuit breaker: `POST /admin/circuit-breakers/reset`
4. Adjust failure threshold if too sensitive

---

## Disaster Recovery

### Backup Procedures

**What to Backup**:
1. BMAD installation directory (`$BMAD_ROOT_PATH`)
2. Configuration files (`config/`)
3. Custom agents and workflows
4. Metrics data (if persisting)

**Backup Schedule**:
- Daily: Full backup
- Hourly: Incremental backup (custom agents/workflows only)

**Backup Script**:
```bash
#!/bin/bash
# backup.sh

BACKUP_DIR="/backups/bmad/$(date +%Y%m%d_%H%M%S)"
mkdir -p $BACKUP_DIR

# Backup BMAD installation
tar -czf $BACKUP_DIR/bmad-installation.tar.gz $BMAD_ROOT_PATH

# Backup config
cp -r config/ $BACKUP_DIR/config/

# Verify backup integrity
tar -tzf $BACKUP_DIR/bmad-installation.tar.gz > /dev/null
if [ $? -eq 0 ]; then
  echo "Backup successful: $BACKUP_DIR"
else
  echo "Backup failed!"
  exit 1
fi

# Cleanup old backups (keep last 30 days)
find /backups/bmad/ -type d -mtime +30 -exec rm -rf {} \;
```

### Recovery Procedures

**Scenario 1: Service Crash**

```bash
# 1. Check logs
tail -100 /var/log/bmad/app.log

# 2. Restart service
systemctl restart bmad-adapter

# 3. Verify health
curl http://localhost:9090/health/ready

# 4. Monitor metrics
watch -n 1 'curl -s http://localhost:9090/metrics | grep errors'
```

**Scenario 2: Data Corruption**

```bash
# 1. Stop service
systemctl stop bmad-adapter

# 2. Restore from backup
tar -xzf /backups/bmad/latest/bmad-installation.tar.gz -C /

# 3. Validate YAML files
find $BMAD_ROOT_PATH -name "*.yaml" -exec yamllint {} \;

# 4. Start service
systemctl start bmad-adapter

# 5. Verify initialization
curl -X POST http://localhost:9090/bmad/initialize
```

**Scenario 3: Complete System Failure**

```bash
# 1. Provision new server
terraform apply

# 2. Install dependencies
npm ci

# 3. Restore backups
./restore.sh /backups/bmad/latest

# 4. Configure environment
cp .env.production .env

# 5. Start service
npm run start:production

# 6. Run smoke tests
npm run test:smoke

# 7. Switch DNS/Load Balancer
# Manual step - update DNS or LB configuration
```

---

## Performance Optimization

### Cache Tuning

**LRU Cache Size**:
- Default: 50 agents
- Small deployments (<100 agents): 25
- Large deployments (>200 agents): 100-200

**Cache TTL**:
- Default: None (cache never expires)
- High-churn environments: 3600000ms (1 hour)
- Stable environments: Keep default

**Example Configuration**:
```json
{
  "lruCacheMaxSize": 100,
  "lruCacheTTL": 3600000
}
```

### Lazy Loading Optimization

Lazy loading is **enabled by default** for workflows. This provides:
- 90% reduction in initialization time
- Lower memory footprint
- Faster startup

**When to Disable**:
- Very small deployments (<10 workflows)
- Need predictable initialization time
- Pre-warming cache required

### Concurrent Operations

**Default Behavior**:
- Agents registered in parallel during initialization
- No rate limiting on concurrent operations

**Tuning for Large Deployments**:
```javascript
// Custom initialization with batching
const batchSize = 50;
for (let i = 0; i < agents.length; i += batchSize) {
  const batch = agents.slice(i, i + batchSize);
  await Promise.all(batch.map(a => registry.registerAgent(a.module, a.agentName)));
}
```

### Memory Optimization

**Recommendations**:
1. Enable lazy loading (default)
2. Set reasonable LRU cache size
3. Add cache TTL for high-churn environments
4. Monitor memory metrics
5. Run garbage collection in low-traffic periods

---

## Security Operations

### Security Monitoring

**Metrics to Monitor**:
- Path traversal attempts: `grep "SecurityError" /var/log/bmad/app.log | wc -l`
- YAML bomb attempts: `grep "exceeds size limit" /var/log/bmad/app.log | wc -l`
- Failed authentication attempts (if auth added)

**Alerts**:
- 10+ SecurityErrors in 1 hour → Investigate
- 5+ YAML size limit errors in 1 hour → Potential attack

### Vulnerability Scanning

```bash
# Run npm audit
npm audit

# Fix vulnerabilities
npm audit fix

# Check for outdated dependencies
npm outdated

# Update dependencies (test first!)
npm update
```

### Incident Response

**Steps**:
1. **Detect**: Alert triggered or anomaly detected
2. **Assess**: Determine severity and scope
3. **Contain**: Isolate affected systems
4. **Eradicate**: Remove threat/fix vulnerability
5. **Recover**: Restore normal operations
6. **Lessons Learned**: Post-mortem and improvements

**Security Contacts**:
- Security Team: security@example.com
- On-Call Engineer: oncall@example.com
- Escalation: ciso@example.com

---

## Capacity Planning

### Resource Requirements by Scale

| Agents/Workflows | CPU | Memory | Disk | Network |
|------------------|-----|--------|------|---------|
| < 50 | 0.5 cores | 512MB | 1GB | Minimal |
| 50-200 | 1 core | 1GB | 2GB | Low |
| 200-500 | 2 cores | 2GB | 5GB | Medium |
| 500-1000 | 4 cores | 4GB | 10GB | Medium |
| > 1000 | 8+ cores | 8GB+ | 20GB+ | High |

### Scaling Guidelines

**Vertical Scaling** (Single Instance):
- Increase CPU for faster initialization
- Increase memory for larger caches
- Increase disk for more agents/workflows

**Horizontal Scaling** (Multiple Instances):
- Load balancer required
- Shared BMAD installation (NFS/EFS)
- Independent caches (no distributed cache needed)
- Session affinity not required

**Example Kubernetes Deployment**:
```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: bmad-adapter
spec:
  replicas: 3
  template:
    spec:
      containers:
      - name: bmad
        resources:
          requests:
            memory: "1Gi"
            cpu: "1"
          limits:
            memory: "2Gi"
            cpu: "2"
```

### Load Testing

```bash
# Install k6
brew install k6  # or apt-get install k6

# Run load test
k6 run tests/load/initialization.js
k6 run tests/load/agent-lookup.js
k6 run tests/load/workflow-search.js

# Monitor during test
watch -n 1 'curl -s http://localhost:9090/metrics | grep duration'
```

---

## Maintenance Procedures

### Routine Maintenance

**Daily**:
- Check error logs
- Monitor metrics dashboards
- Verify backups completed

**Weekly**:
- Review performance trends
- Check for dependency updates
- Analyze slow queries/operations

**Monthly**:
- Performance regression testing
- Security vulnerability scanning
- Capacity planning review
- Documentation updates

### Log Rotation

**logrotate.conf**:
```
/var/log/bmad/*.log {
  daily
  rotate 30
  compress
  delaycompress
  notifempty
  create 0640 bmad bmad
  sharedscripts
  postrotate
    systemctl reload bmad-adapter
  endscript
}
```

### Cache Management

**Clear Cache** (use sparingly):
```bash
# Via API
curl -X POST http://localhost:9090/admin/cache/clear

# Or restart service
systemctl restart bmad-adapter
```

**Pre-warm Cache**:
```bash
# Trigger initialization
curl -X POST http://localhost:9090/bmad/initialize

# Access common agents
curl http://localhost:9090/bmad/agents/bmm/pm
curl http://localhost:9090/bmad/agents/bmm/dev
curl http://localhost:9090/bmad/agents/bmm/architect
```

---

## Quick Reference

### Common Commands

```bash
# Start service
npm start

# Run tests
npm test

# Check logs
tail -f /var/log/bmad/app.log

# View metrics
curl http://localhost:9090/metrics

# Health check
curl http://localhost:9090/health/ready

# Clear cache
curl -X POST http://localhost:9090/admin/cache/clear

# Trigger initialization
curl -X POST http://localhost:9090/bmad/initialize
```

### Emergency Procedures

1. **Service Down**: `systemctl restart bmad-adapter`
2. **High Memory**: Reduce LRU cache size, restart
3. **High Errors**: Check logs, rollback if needed
4. **Security Incident**: Follow incident response playbook

### Support Contacts

- **Operations Team**: ops@example.com
- **Engineering Team**: engineering@example.com
- **On-Call**: oncall@example.com (PagerDuty)
- **Security Team**: security@example.com

---

**Document Version**: 1.0  
**Last Updated**: 2025-11-17  
**Next Review Date**: 2025-12-17

/**
 * BMAD Workflow Discovery
 *
 * Discovers workflow YAML files in the BMAD installation.
 * Scans {rootPath}/src/modules/[module]/workflows (recursively) for .workflow.yaml files
 *
 * @module WorkflowDiscovery
 */

import { Logger, createLogger } from '../../utils/logger.js';

export interface WorkflowDiscoveryOptions {
  rootPath: string;
  debug?: boolean;
  logger?: Logger;
}

export class WorkflowDiscovery {
  private readonly rootPath: string;
  private readonly debug: boolean;
  private readonly logger: Logger;

  constructor(options: WorkflowDiscoveryOptions) {
    this.rootPath = options.rootPath;
    this.debug = options.debug || false;
    this.logger = options.logger || createLogger({
      name: 'WorkflowDiscovery',
      enabled: options.debug
    });
  }

  /**
   * Discover all workflow YAML files
   *
   * Scans: {rootPath}/src/modules/[module]/workflows (recursively) for .workflow.yaml files
   *
   * @returns Array of discovered workflow metadata
   */
  async discoverWorkflows(): Promise<Array<{
    module: string;
    workflowName: string;
    filePath: string;
  }>> {
    const { promises: fs } = await import('fs');
    const path = await import('path');
    const discovered: Array<{ module: string; workflowName: string; filePath: string }> = [];

    const modulesPath = path.join(this.rootPath, 'src', 'modules');

    // Check if modules directory exists
    const modulesExist = await fs.access(modulesPath).then(() => true).catch(() => false);
    if (!modulesExist) {
      this.log(`Modules directory not found: ${modulesPath}`);
      return discovered;
    }

    // Read all module directories
    const modules = await fs.readdir(modulesPath, { withFileTypes: true });

    for (const moduleEntry of modules) {
      if (!moduleEntry.isDirectory()) continue;

      const moduleName = moduleEntry.name;
      const workflowsPath = path.join(modulesPath, moduleName, 'workflows');

      // Recursively scan workflows directory
      const workflows = await this.scanWorkflowDirectory(workflowsPath, moduleName);
      discovered.push(...workflows);
    }

    return discovered;
  }

  /**
   * Recursively scan workflow directory for .workflow.yaml files
   */
  private async scanWorkflowDirectory(
    dirPath: string,
    moduleName: string
  ): Promise<Array<{ module: string; workflowName: string; filePath: string }>> {
    const { promises: fs } = await import('fs');
    const path = await import('path');
    const discovered: Array<{ module: string; workflowName: string; filePath: string }> = [];

    // Check if directory exists
    const dirExists = await fs.access(dirPath).then(() => true).catch(() => false);
    if (!dirExists) {
      return discovered;
    }

    // Read directory entries
    const entries = await fs.readdir(dirPath, { withFileTypes: true });

    for (const entry of entries) {
      const entryPath = path.join(dirPath, entry.name);

      if (entry.isDirectory()) {
        // Recursively scan subdirectories
        const subWorkflows = await this.scanWorkflowDirectory(entryPath, moduleName);
        discovered.push(...subWorkflows);
      } else if (entry.isFile() && entry.name.endsWith('.workflow.yaml')) {
        // Extract workflow name from filename
        const workflowName = entry.name.replace(/\.workflow\.yaml$/, '');

        // Validate workflow name (kebab-case)
        if (!/^[a-z][a-z0-9-]*$/.test(workflowName)) {
          this.log(`Skipping invalid workflow filename: ${entry.name} (must be kebab-case)`);
          continue;
        }

        discovered.push({
          module: moduleName,
          workflowName,
          filePath: entryPath
        });
      }
    }

    return discovered;
  }

  private log(message: string): void {
    if (this.debug) {
      this.logger.debug(message);
    }
  }
}

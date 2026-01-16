// Semaphore CI workflow management utilities

const SEMAPHORE_TOKEN = import.meta.env.VITE_SEMAPHORE_TOKEN;
const SEMAPHORE_ORG = import.meta.env.VITE_SEMAPHORE_ORG;
const SEMAPHORE_PROJECT_ID = import.meta.env.VITE_SEMAPHORE_PROJECT_ID;

// Validate environment variables
if (!SEMAPHORE_TOKEN || !SEMAPHORE_ORG || !SEMAPHORE_PROJECT_ID) {
  console.warn('⚠️ Semaphore configuration missing');
}

/**
 * Generate a unique subdomain for the user
 * @param {string} username - The logged-in username
 * @returns {string} - Subdomain like "bharanitest007"
 */
const generateUserSubdomain = (username) => {
  const randomNumber = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
  const cleanUsername = username.toLowerCase().replace(/[^a-z0-9]/g, '');
  return `${cleanUsername}${randomNumber}`;
};

/**
 * Trigger Semaphore workflow deployment
 * @param {string} username - The logged-in username
 * @param {string} branch - Branch name (default: 'main')
 * @returns {Promise<{success: boolean, wf_id?: string, error?: string, subdomain?: string}>}
 */
export const triggerWorkflow = async (username, branch = 'main') => {
  try {
    // Validate configuration
    if (!SEMAPHORE_TOKEN) {
      throw new Error('System configuration error. Please contact support.');
    }
    if (!SEMAPHORE_ORG || !SEMAPHORE_PROJECT_ID) {
      throw new Error('System configuration error. Please contact support.');
    }

    if (!username) {
      throw new Error('Username is required to trigger workflow.');
    }

    // Generate unique subdomain for this user
    const subdomain = generateUserSubdomain(username);

    const response = await fetch(
      `https://${SEMAPHORE_ORG}.semaphoreci.com/api/v1alpha/plumber-workflows`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Token ${SEMAPHORE_TOKEN}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          project_id: SEMAPHORE_PROJECT_ID,
          reference: branch,
          pipeline_file: '.semaphore/semaphore.yml', // Default pipeline file
          // Pass subdomain as environment variable (matches your workflow's TUNNEL_SUBDOMAIN)
          env_vars: [
            {
              name: 'TUNNEL_SUBDOMAIN',
              value: subdomain
            },
            {
              name: 'USERNAME',
              value: username
            },
            {
              name: 'DURATION',
              value: '60' // Default 60 minutes, can be made configurable
            }
          ]
        })
      }
    );

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      
      // Provide helpful error messages
      if (response.status === 403 || response.status === 401) {
        throw new Error('Access denied. Please check your permissions or try again.');
      } else if (response.status === 404) {
        throw new Error('System configuration error. Please contact support.');
      }
      
      throw new Error(errorData.message || `System error: ${response.status}`);
    }

    const data = await response.json();
    
    return {
      success: true,
      wf_id: data.workflow?.wf_id,
      subdomain: subdomain
    };
  } catch (error) {
    return { success: false, error: error.message };
  }
};

/**
 * Get workflow status
 * @param {string} wfId - The workflow ID
 * @returns {Promise<{success: boolean, status?: string, state?: string, error?: string}>}
 */
export const getWorkflowStatus = async (wfId) => {
  try {
    if (!SEMAPHORE_TOKEN || !SEMAPHORE_ORG) {
      throw new Error('System configuration error.');
    }

    const response = await fetch(
      `https://${SEMAPHORE_ORG}.semaphoreci.com/api/v1alpha/plumber-workflows/${wfId}`,
      {
        headers: {
          'Authorization': `Token ${SEMAPHORE_TOKEN}`,
        }
      }
    );

    if (!response.ok) {
      throw new Error(`System error: ${response.status}`);
    }

    const data = await response.json();
    
    return {
      success: true,
      state: data.workflow?.state, // queued, running, done
      created_at: data.workflow?.created_at,
      wf_id: data.workflow?.wf_id
    };
  } catch (error) {
    return { success: false, error: error.message };
  }
};

/**
 * Get pipeline status for a workflow
 * @param {string} pipelineId - The pipeline ID
 * @returns {Promise<{success: boolean, state?: string, result?: string, error?: string}>}
 */
export const getPipelineStatus = async (pipelineId) => {
  try {
    if (!SEMAPHORE_TOKEN || !SEMAPHORE_ORG) {
      throw new Error('System configuration error.');
    }

    const response = await fetch(
      `https://${SEMAPHORE_ORG}.semaphoreci.com/api/v1alpha/pipelines/${pipelineId}`,
      {
        headers: {
          'Authorization': `Token ${SEMAPHORE_TOKEN}`,
        }
      }
    );

    if (!response.ok) {
      throw new Error(`System error: ${response.status}`);
    }

    const data = await response.json();
    
    return {
      success: true,
      state: data.pipeline?.state, // pending, queuing, running, stopping, done
      result: data.pipeline?.result, // passed, failed, stopped, canceled
      pipeline_id: data.pipeline?.ppl_id
    };
  } catch (error) {
    return { success: false, error: error.message };
  }
};

/**
 * Stop a running workflow
 * @param {string} wfId - The workflow ID
 * @returns {Promise<{success: boolean, error?: string}>}
 */
export const stopWorkflow = async (wfId) => {
  try {
    if (!SEMAPHORE_TOKEN || !SEMAPHORE_ORG) {
      throw new Error('System configuration error.');
    }

    const response = await fetch(
      `https://${SEMAPHORE_ORG}.semaphoreci.com/api/v1alpha/plumber-workflows/${wfId}/stop`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Token ${SEMAPHORE_TOKEN}`,
        }
      }
    );

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.message || `Failed to stop workflow: ${response.status}`);
    }

    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
};

/**
 * Poll workflow until it reaches running state
 * @param {string} wfId - The workflow ID
 * @param {Function} onProgress - Progress callback
 * @returns {Promise<{success: boolean, error?: string}>}
 */
export const pollWorkflowUntilRunning = async (wfId, onProgress) => {
  const maxAttempts = 60; // 5 minutes max (5 seconds * 60)
  let attempts = 0;

  while (attempts < maxAttempts) {
    attempts++;

    // Get workflow status
    const statusResult = await getWorkflowStatus(wfId);
    
    if (!statusResult.success) {
      return { success: false, error: statusResult.error };
    }

    // Update progress
    if (onProgress) {
      onProgress({
        state: statusResult.state,
        attempt: attempts,
        maxAttempts
      });
    }

    // Check if workflow is done (could be success or failure)
    if (statusResult.state === 'done') {
      // Need to check pipeline result to determine success/failure
      return { success: true };
    }

    // Check if workflow is running
    if (statusResult.state === 'running') {
      return { success: true };
    }

    // Wait 5 seconds before next check
    await new Promise(resolve => setTimeout(resolve, 5000));
  }

  return { success: false, error: 'Deployment timeout - workflow did not reach running state' };
};

/**
 * Get the latest workflow run for the project
 * @returns {Promise<object|null>}
 */
export const getLatestWorkflowRun = async () => {
  try {
    if (!SEMAPHORE_TOKEN || !SEMAPHORE_ORG || !SEMAPHORE_PROJECT_ID) {
      return null;
    }

    const response = await fetch(
      `https://${SEMAPHORE_ORG}.semaphoreci.com/api/v1alpha/plumber-workflows?project_id=${SEMAPHORE_PROJECT_ID}&page=1`,
      {
        headers: {
          'Authorization': `Token ${SEMAPHORE_TOKEN}`,
        }
      }
    );

    if (!response.ok) {
      throw new Error(`System error: ${response.status}`);
    }

    const data = await response.json();
    return data[0] || null; // Return first workflow
  } catch (error) {
    return null;
  }
};

/**
 * Get the latest running workflow ID
 * @returns {Promise<string|null>}
 */
export const getLatestRunningWorkflowId = async () => {
  try {
    const latestWorkflow = await getLatestWorkflowRun();
    
    if (latestWorkflow && latestWorkflow.state === 'running') {
      return latestWorkflow.wf_id;
    }
    
    return null;
  } catch (error) {
    return null;
  }
};

// Alias for compatibility with existing code
export const cancelWorkflowRun = stopWorkflow;
export const getWorkflowRunStatus = getWorkflowStatus;

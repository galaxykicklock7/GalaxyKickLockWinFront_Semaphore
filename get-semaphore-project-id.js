#!/usr/bin/env node

/**
 * Helper script to fetch Semaphore project ID
 * Usage: node get-semaphore-project-id.js
 */

const SEMAPHORE_TOKEN = 'NOCdHBFPbUf8mMybr2mN';
const SEMAPHORE_ORG = 'galaxykicklock';

async function getProjects() {
  try {
    console.log('Fetching Semaphore projects...\n');
    
    const response = await fetch(
      `https://${SEMAPHORE_ORG}.semaphoreci.com/api/v1alpha/projects`,
      {
        headers: {
          'Authorization': `Token ${SEMAPHORE_TOKEN}`,
        }
      }
    );

    if (!response.ok) {
      throw new Error(`API Error: ${response.status} ${response.statusText}`);
    }

    const projects = await response.json();
    
    if (!projects || projects.length === 0) {
      console.log('No projects found.');
      return;
    }

    console.log(`Found ${projects.length} project(s):\n`);
    
    projects.forEach((project, index) => {
      console.log(`${index + 1}. ${project.metadata?.name || 'Unnamed Project'}`);
      console.log(`   Project ID: ${project.metadata?.id}`);
      console.log(`   Created: ${new Date(project.metadata?.create_time * 1000).toLocaleString()}`);
      console.log(`   Repository: ${project.spec?.repository?.url || 'N/A'}`);
      console.log('');
    });

    // Find the specific project
    const targetProject = projects.find(p => 
      p.metadata?.name?.toLowerCase().includes('galaxykickpipelinewin-drei') ||
      p.metadata?.name?.toLowerCase().includes('galaxy') ||
      p.metadata?.name?.toLowerCase().includes('kick')
    );

    if (targetProject) {
      console.log('✅ Found matching project:');
      console.log(`   Name: ${targetProject.metadata?.name}`);
      console.log(`   Project ID: ${targetProject.metadata?.id}`);
      console.log('\n📋 Add this to your .env file:');
      console.log(`VITE_SEMAPHORE_PROJECT_ID=${targetProject.metadata?.id}`);
    } else {
      console.log('⚠️  Could not automatically identify the target project.');
      console.log('Please manually select the correct project ID from the list above.');
    }

  } catch (error) {
    console.error('❌ Error:', error.message);
    
    if (error.message.includes('401')) {
      console.error('\nAuthentication failed. Please check your API token.');
    } else if (error.message.includes('404')) {
      console.error('\nOrganization not found. Please check the organization name.');
    }
  }
}

// Run the script
getProjects();

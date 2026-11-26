<template>
  <div class="p-2" data-testid="bulk-tags">
    <oc-text-input v-model="tag" :label="$gettext('Tag')" :disabled="busy" class="w-full" />
    <p v-if="!editable" class="text-sm" v-text="$gettext('All selected files must be editable.')" />
    <div class="flex gap-2 mt-2">
      <oc-button :disabled="disabled" @click="applyTag('add')">
        {{ $gettext('Add to selected') }}
      </oc-button>
      <oc-button :disabled="disabled" @click="applyTag('remove')">
        {{ $gettext('Remove from selected') }}
      </oc-button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, unref } from 'vue'
import { Resource, isShareResource, isTrashResource } from '@opencloud-eu/web-client'
import { useClientService, useMessages, useResourcesStore } from '@opencloud-eu/web-pkg'
import { useGettext } from 'vue3-gettext'

const props = defineProps<{ resources: Resource[] }>()
const { $gettext, $ngettext } = useGettext()
const clientService = useClientService()
const resourcesStore = useResourcesStore()
const { showErrorMessage, showMessage } = useMessages()
const tag = ref('')
const busy = ref(false)

const editable = computed(
  () =>
    props.resources.length > 1 &&
    props.resources.every(
      (resource) =>
        resource.type === 'file' &&
        !isTrashResource(resource) &&
        !isShareResource(resource) &&
        !!resource.fileId &&
        Array.isArray(resource.tags) &&
        !resource.locked &&
        (typeof resource.canEditTags !== 'function' || resource.canEditTags())
    )
)
const disabled = computed(
  () => unref(busy) || !unref(editable) || !unref(tag).trim() || /[,\r\n]/.test(unref(tag))
)

async function applyTag(operation: 'add' | 'remove') {
  if (unref(disabled)) return

  const label = unref(tag).trim()
  const resources = [...props.resources]
  const errors: Error[] = []
  busy.value = true
  try {
    for (const resource of resources) {
      const currentTags = resource.tags
      if ((operation === 'add') === currentTags.includes(label)) continue
      try {
        const request = { resourceId: resource.fileId, tags: [label] }
        if (operation === 'add') {
          await clientService.graphAuthenticated.tags.assignTags(request)
        } else {
          await clientService.graphAuthenticated.tags.unassignTags(request)
        }
        const current = resourcesStore.resources.find((item) => item.id === resource.id)
        if (current && Array.isArray(current.tags)) {
          resourcesStore.updateResourceField({
            id: resource.id,
            field: 'tags',
            value:
              operation === 'add'
                ? [...new Set([...current.tags, label])]
                : current.tags.filter((value) => value !== label)
          })
        }
      } catch (error) {
        errors.push(error as Error)
      }
    }
    if (errors.length) {
      showErrorMessage({
        title: $ngettext(
          'Could not confirm tag updates for %{count} file',
          'Could not confirm tag updates for %{count} files',
          errors.length,
          { count: errors.length.toString() }
        ),
        errors
      })
    } else {
      showMessage({ title: $gettext('Tags updated') })
    }
  } finally {
    busy.value = false
  }
}
</script>

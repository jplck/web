import { Resource } from '@opencloud-eu/web-client'
import { ClientService, useMessages, useResourcesStore } from '@opencloud-eu/web-pkg'
import { defaultComponentMocks, defaultPlugins, mount } from '@opencloud-eu/web-test-helpers'
import { flushPromises } from '@vue/test-utils'
import { mockDeep } from 'vitest-mock-extended'
import BulkTags from '../../../../../src/components/SideBar/Details/BulkTags.vue'

function file(id: string, tags: string[] = []): Resource {
  return { id, fileId: id, name: id, type: 'file', tags } as Resource
}

function createWrapper(resources: Resource[]) {
  const clientService = mockDeep<ClientService>()
  const mocks = { ...defaultComponentMocks(), $clientService: clientService }
  const wrapper = mount(BulkTags, {
    props: { resources },
    global: {
      plugins: [...defaultPlugins({ piniaOptions: { resourcesStore: { resources } } })],
      mocks,
      provide: mocks
    }
  })
  return { wrapper, clientService }
}

describe('BulkTags', () => {
  it('adds only the missing tag and preserves other tags', async () => {
    const { wrapper, clientService } = createWrapper([
      file('a', ['existing']),
      file('b', ['queue', 'other'])
    ])
    await wrapper.find('input').setValue('queue')
    await wrapper.findAll('button')[0].trigger('click')
    await flushPromises()

    expect(clientService.graphAuthenticated.tags.assignTags).toHaveBeenCalledTimes(1)
    expect(clientService.graphAuthenticated.tags.assignTags).toHaveBeenCalledWith({
      resourceId: 'a',
      tags: ['queue']
    })
    expect(useResourcesStore().updateResourceField).toHaveBeenCalledWith({
      id: 'a',
      field: 'tags',
      value: ['existing', 'queue']
    })
  })

  it('removes only the requested tag where it exists', async () => {
    const { wrapper, clientService } = createWrapper([
      file('a', ['queue', 'keep']),
      file('b', ['keep'])
    ])
    await wrapper.find('input').setValue('queue')
    await wrapper.findAll('button')[1].trigger('click')
    await flushPromises()

    expect(clientService.graphAuthenticated.tags.unassignTags).toHaveBeenCalledTimes(1)
    expect(clientService.graphAuthenticated.tags.unassignTags).toHaveBeenCalledWith({
      resourceId: 'a',
      tags: ['queue']
    })
    expect(useResourcesStore().updateResourceField).toHaveBeenCalledWith({
      id: 'a',
      field: 'tags',
      value: ['keep']
    })
  })

  it('continues after an individual failure and reports it', async () => {
    const { wrapper, clientService } = createWrapper([file('a'), file('b')])
    clientService.graphAuthenticated.tags.assignTags
      .mockRejectedValueOnce(new Error('failed'))
      .mockResolvedValueOnce(undefined)
    await wrapper.find('input').setValue('queue')
    await wrapper.findAll('button')[0].trigger('click')
    await flushPromises()

    expect(clientService.graphAuthenticated.tags.assignTags).toHaveBeenCalledTimes(2)
    expect(useResourcesStore().updateResourceField).toHaveBeenCalledTimes(1)
    expect(useMessages().showErrorMessage).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Could not confirm tag updates for 1 file' })
    )
  })

  it('uses the original selection if it changes while requests are running', async () => {
    const first = file('a')
    const second = file('b')
    const { wrapper, clientService } = createWrapper([first, second])
    const { promise, resolve } = Promise.withResolvers<void>()
    clientService.graphAuthenticated.tags.assignTags.mockReturnValueOnce(promise)
    await wrapper.find('input').setValue('queue')
    await wrapper.findAll('button')[0].trigger('click')
    await wrapper.setProps({ resources: [file('c'), file('d')] })
    resolve()
    await flushPromises()

    expect(clientService.graphAuthenticated.tags.assignTags).toHaveBeenCalledTimes(2)
    expect(clientService.graphAuthenticated.tags.assignTags).toHaveBeenLastCalledWith({
      resourceId: 'b',
      tags: ['queue']
    })
  })

  it.each([
    [{ ...file('a'), locked: true }, file('b')],
    [{ ...file('a'), canEditTags: () => false }, file('b')],
    [file('a'), { ...file('b'), type: 'folder' }],
    [file('a'), { ...file('b'), ddate: '2026-01-01' }],
    [file('a'), { ...file('b'), sharedWith: [] }]
  ])('disables edits for an ineligible selection', async (first, second) => {
    const { wrapper, clientService } = createWrapper([first as Resource, second as Resource])
    await wrapper.find('input').setValue('queue')
    expect(
      wrapper.findAll('button').every((button) => button.attributes('disabled') !== undefined)
    ).toBe(true)
    expect(clientService.graphAuthenticated.tags.assignTags).not.toHaveBeenCalled()
  })

  it('rejects empty or comma-separated tags', async () => {
    const { wrapper } = createWrapper([file('a'), file('b')])
    for (const value of [' ', 'one,two']) {
      await wrapper.find('input').setValue(value)
      expect(
        wrapper.findAll('button').every((button) => button.attributes('disabled') !== undefined)
      ).toBe(true)
    }
  })
})

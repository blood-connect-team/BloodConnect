import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { BloodStoryEditor } from '../../src/pages/Admin/BloodStoryEditor';
import { listBloodStoryQueue, reviewBloodStory } from '../../src/services/bloodStories';

vi.mock('../../src/services/bloodStories', () => ({ listBloodStoryQueue: vi.fn(), reviewBloodStory: vi.fn() }));
afterEach(() => { cleanup(); vi.resetAllMocks(); vi.restoreAllMocks(); });

it('lets an admin replace one of six featured stories with a pending story', async () => {
  const featured = Array.from({ length: 6 }, (_, index) => ({ id: 'featured-' + index, position: index + 1, title: 'Synthetic ' + index }));
  const pending = { id: 'pending', status: 'pending', source_title: 'Synthetic new story',
    source_url: 'https://example.test/story', publisher: 'Example' };
  vi.mocked(listBloodStoryQueue).mockImplementation(async (status) => status === 'featured' ? featured : [pending]);
  vi.mocked(reviewBloodStory).mockResolvedValue();
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  render(<BloodStoryEditor />);
  fireEvent.click(await screen.findByRole('button', { name: 'Review' }));
  fireEvent.change(screen.getByLabelText('Replace featured story'), { target: { value: 'featured-2' } });
  fireEvent.click(screen.getByRole('button', { name: 'Feature story' }));
  await waitFor(() => expect(reviewBloodStory).toHaveBeenCalledWith('pending', 'feature',
    expect.objectContaining({ title: 'Synthetic new story', summary: expect.any(String) }), 'featured-2'));
});

import { baseApi } from '@/app/store/baseApi'
import { profileCompleted } from '@/features/auth/authSlice'

export const profileApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getProfile: build.query({
      query: () => '/patient/profile',
      transformResponse: (response) => response.profile,
      providesTags: ['Profile'],
    }),
    getProfileStatus: build.query({
      query: () => '/patient/profile/status',
      transformResponse: (response) => response.complete,
    }),
    saveProfile: build.mutation({
      query: (body) => ({ url: '/patient/profile', method: 'PUT', body }),
      // Write the saved profile straight into the cache so guards never see a gap.
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled
          dispatch(profileCompleted())
          dispatch(profileApi.util.upsertQueryData('getProfile', undefined, data.profile))
          dispatch(
            profileApi.util.upsertQueryData('getPreferences', undefined, {
              preferredLanguage: data.profile.preferredLanguage,
              accessibility: data.profile.accessibility ?? [],
            }),
          )
        } catch {
          /* the form shows the error */
        }
      },
    }),
    getPreferences: build.query({
      query: () => '/patient/preferences',
      transformResponse: (response) => response.preferences,
      providesTags: ['Profile'],
    }),
    updatePreferences: build.mutation({
      query: (body) => ({ url: '/patient/preferences', method: 'PATCH', body }),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled
          dispatch(profileApi.util.upsertQueryData('getPreferences', undefined, data.preferences))
          dispatch(
            profileApi.util.updateQueryData('getProfile', undefined, (draft) => {
              if (!draft) return
              draft.preferredLanguage = data.preferences.preferredLanguage
              draft.accessibility = data.preferences.accessibility
            }),
          )
        } catch {
          /* caller handles rollback and error toast */
        }
      },
    }),
  }),
})

export const {
  useGetProfileQuery,
  useGetProfileStatusQuery,
  useSaveProfileMutation,
  useGetPreferencesQuery,
  useUpdatePreferencesMutation,
} = profileApi

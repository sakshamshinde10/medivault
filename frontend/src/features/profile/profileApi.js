import { baseApi } from '@/app/store/baseApi'

export const profileApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getProfile: build.query({
      query: () => '/patient/profile',
      transformResponse: (response) => response.profile,
      providesTags: ['Profile'],
    }),
    saveProfile: build.mutation({
      query: (body) => ({ url: '/patient/profile', method: 'PUT', body }),
      // Write the saved profile straight into the cache so guards never see a gap.
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled
          dispatch(profileApi.util.upsertQueryData('getProfile', undefined, data.profile))
        } catch {
          /* the form shows the error */
        }
      },
    }),
  }),
})

export const { useGetProfileQuery, useSaveProfileMutation } = profileApi

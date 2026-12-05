<script setup lang="ts">
/**
 * The Customers parent: what its tabs share, and the tab on screen. It has no view of its own,
 * so a bare `/customers` opens the list. The tab bar appears once there is a second tab.
 */
const { t } = useI18n()

definePageMeta({ redirect: '/customers/list' })
</script>

<template>
  <div>
    <CommonPageHeader :title="t('customers.title')" :subtitle="t('customers.subtitle')" />
    <NuxtPage />
  </div>
</template>

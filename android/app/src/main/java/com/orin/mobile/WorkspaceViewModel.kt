package com.orin.mobile

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn

data class WorkspaceState(
    val loading: Boolean = true,
    val events: List<Event> = emptyList(),
    val error: String? = null,
)

@OptIn(ExperimentalCoroutinesApi::class)
class WorkspaceViewModel(
    private val repository: EventsRepository,
    private val uid: String,
    private val isOrganizer: Boolean,
) : ViewModel() {
    private val reloadTrigger = MutableStateFlow(0)

    val state = reloadTrigger
        .flatMapLatest {
            repository.observeEvents(uid, isOrganizer)
                .map { WorkspaceState(loading = false, events = it, error = null) }
                .catch { failure ->
                    emit(WorkspaceState(loading = false, error = failure.localizedMessage ?: "Unable to connect right now."))
                }
        }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), WorkspaceState())

    fun retry() {
        reloadTrigger.value += 1
    }

    companion object {
        fun factory(repository: EventsRepository, uid: String, isOrganizer: Boolean): ViewModelProvider.Factory =
            object : ViewModelProvider.Factory {
                @Suppress("UNCHECKED_CAST")
                override fun <T : ViewModel> create(modelClass: Class<T>): T =
                    WorkspaceViewModel(repository, uid, isOrganizer) as T
            }
    }
}

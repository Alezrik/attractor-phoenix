defmodule AttractorPhoenix.LLMAdapters.Payload do
  @moduledoc false

  @spec merge_provider_options(map(), map() | nil) :: map()
  def merge_provider_options(payload, provider_options)
      when is_map(payload) and is_map(provider_options) do
    Enum.reduce(provider_options, payload, fn {key, value}, acc ->
      Map.put(acc, canonical_payload_key(acc, key), stringify_map_keys(value))
    end)
  end

  def merge_provider_options(payload, _provider_options), do: payload

  @spec stringify_map_keys(term()) :: term()
  def stringify_map_keys(map) when is_map(map) do
    Map.new(map, fn {key, value} -> {to_string(key), stringify_map_keys(value)} end)
  end

  def stringify_map_keys(list) when is_list(list), do: Enum.map(list, &stringify_map_keys/1)
  def stringify_map_keys(value), do: value

  defp canonical_payload_key(payload, key) do
    encoded_key = to_string(key)

    Enum.find(Map.keys(payload), encoded_key, fn existing_key ->
      to_string(existing_key) == encoded_key
    end)
  end
end
